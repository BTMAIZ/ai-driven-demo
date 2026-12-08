#!/usr/bin/env bash
# Azure の環境を作る（何度実行してもよい）
#
# 前提：az login 済み（使うサブスクリプションが既定）、gh auth login 済み、Node.js 24
# 設定：infra/.env（infra/env.example をコピー）
# 結果：infra/.env.out に、GitHub の Variables に入れる値などを書く（画面には出さない）
#
# 手作業が残るもの（このスクリプトのあとに行う）：
#   - GitHub App の秘密鍵を Key Vault に入れる → scripts/azure-put-app-key.sh
#   - アクショングループの通知先メールの確認（届いたメールのリンクを押す）
#   - GitHub 側の設定 → scripts/github-setup.sh
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need RG LOCATION GITHUB_REPO GITHUB_APP_CLIENT_ID

az account show -o none 2>/dev/null || die "az login してください"

# ---------- Entra ID アプリ（GitHub Actions が OIDC でログインする先） ----------

# アプリ・サービスプリンシパル・フェデレーション資格情報を用意し、Client ID を返す
ensure_entra_app() {
  local name="$1" subject="$2" appid fic
  appid=$(az ad app list --display-name "$name" --query "[0].appId" -o tsv)
  if [ -z "$appid" ]; then
    info "アプリを作成: $name"
    appid=$(az ad app create --display-name "$name" --sign-in-audience AzureADMyOrg --query appId -o tsv)
  fi
  if ! az ad sp show --id "$appid" -o none 2>/dev/null; then
    az ad sp create --id "$appid" -o none
  fi
  fic="$TMP_DIR/fic-$name.json"
  cat > "$fic" <<EOF
{"name":"github-main","issuer":"https://token.actions.githubusercontent.com","subject":"$subject","audiences":["api://AzureADTokenExchange"]}
EOF
  if az ad app federated-credential list --id "$appid" --query "[].name" -o tsv | grep -qx github-main; then
    az ad app federated-credential update --id "$appid" --federated-credential-id github-main --parameters "@$(winpath "$fic")" -o none
  else
    az ad app federated-credential create --id "$appid" --parameters "@$(winpath "$fic")" -o none
  fi
  printf '%s' "$appid"
}

# ---------- Bicep ----------

# main.bicep を配置し、出力を $TMP_DIR/outputs.json に書く
# 引数：alertRelayUrl feedbackRelayKey（空なら、アラートと中継設定を作らない）
deploy_bicep() {
  local params="$TMP_DIR/params.json"
  ALERT_RELAY_URL="$1" FEEDBACK_RELAY_KEY="$2" node -e '
    const e = process.env;
    const p = {
      location: e.LOCATION,
      baseName: e.BASE_NAME,
      alertEmail: e.ALERT_EMAIL || "",
      budgetAmount: Number(e.BUDGET_AMOUNT || 5000),
      githubAppClientId: e.GITHUB_APP_CLIENT_ID,
      githubRepository: e.GITHUB_REPO,
      deployPrincipalId: e.DEPLOY_OID,
      readerPrincipalId: e.READER_OID,
      alertRelayUrl: e.ALERT_RELAY_URL || "",
      feedbackRelayKey: e.FEEDBACK_RELAY_KEY || "",
    };
    if (e.SUFFIX) p.suffix = e.SUFFIX;
    if (e.BUDGET_START_DATE) p.budgetStartDate = e.BUDGET_START_DATE;
    const out = { "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#", contentVersion: "1.0.0.0", parameters: {} };
    for (const [k, v] of Object.entries(p)) out.parameters[k] = { value: v };
    require("fs").writeFileSync(process.argv[1], JSON.stringify(out), { mode: 0o600 });
  ' "$params"
  az deployment group create -g "$RG" -n "main-$(date +%Y%m%d%H%M%S)" \
    --template-file "$(winpath "$ROOT/infra/main.bicep")" \
    --parameters "@$(winpath "$params")" \
    --query "properties" -o json > "$TMP_DIR/outputs.json"
  rm -f "$params"
}

# 関数キーを取り出す（画面には出さない）。コード配置の直後は取れないことがあるので待つ
function_key() {
  local fn="$1" name="$2" key="" i
  for i in $(seq 1 18); do
    key=$(az functionapp function keys list -g "$RG" -n "$fn" --function-name "$name" --query default -o tsv 2>/dev/null || true)
    [ -n "$key" ] && break
    [ "${3:-wait}" = "nowait" ] && break
    sleep 10
  done
  printf '%s' "$key"
}

# ---------- 実行 ----------

step "1/6 リソースグループ（$RG / $LOCATION）"
az group create -n "$RG" -l "$LOCATION" -o none

step "2/6 GitHub Actions 用の Entra ID アプリ"
SUBJECT="${OIDC_SUBJECT:-$(oidc_subject "$GITHUB_REPO")}"
DEPLOY_CID=$(ensure_entra_app "$DEPLOY_APP_NAME" "$SUBJECT")
READER_CID=$(ensure_entra_app "$READER_APP_NAME" "$SUBJECT")
DEPLOY_OID=$(az ad sp show --id "$DEPLOY_CID" --query id -o tsv)
READER_OID=$(az ad sp show --id "$READER_CID" --query id -o tsv)
export DEPLOY_OID READER_OID
info "デプロイ用：$DEPLOY_APP_NAME／ログ読み取り用：$READER_APP_NAME"

# 2回目以降の実行では、すでにある関数キーを使う（中継設定とアラートを消さないため）
FUNC_NAME="${FUNCTION_APP_NAME:-}"
ALERT_URL=""; FEEDBACK_KEY=""
if [ -n "$FUNC_NAME" ] && az functionapp show -g "$RG" -n "$FUNC_NAME" -o none 2>/dev/null; then
  FUNC_HOST="${FUNCTION_APP_HOST:-}"
  akey=$(function_key "$FUNC_NAME" alertRelay nowait)
  FEEDBACK_KEY=$(function_key "$FUNC_NAME" feedbackRelay nowait)
  [ -n "$akey" ] && [ -n "$FUNC_HOST" ] && ALERT_URL="https://$FUNC_HOST/api/alertRelay?code=$akey"
  unset akey
fi

step "3/6 Azure のリソース（Bicep）"
deploy_bicep "$ALERT_URL" "$FEEDBACK_KEY"
O="$TMP_DIR/outputs.json"
WEB_APP=$(json_get "$O" outputs.webAppName.value)
WEB_HOST=$(json_get "$O" outputs.webAppHost.value)
FUNC_NAME=$(json_get "$O" outputs.functionAppName.value)
FUNC_HOST=$(json_get "$O" outputs.functionAppHost.value)
KV_NAME=$(json_get "$O" outputs.keyVaultName.value)
WS_ID=$(json_get "$O" outputs.workspaceCustomerId.value)
info "Web アプリ：$WEB_APP／Functions：$FUNC_NAME／Key Vault：$KV_NAME"

step "4/6 中継用 Functions のコードを配置"
SRC="$ROOT/azure/alert-relay"
( cd "$SRC" && npm ci --omit=dev --no-audit --no-fund --loglevel=error )
ZIP="$TMP_DIR/alert-relay.zip"
if command -v zip >/dev/null 2>&1; then
  ( cd "$SRC" && zip -qr "$ZIP" host.json package.json src node_modules )
elif [ -x /c/Windows/System32/tar.exe ]; then
  # Windows の PowerShell 5.1 の Compress-Archive は区切り文字が「\」になり、Linux 側で読めないため tar.exe を使う
  /c/Windows/System32/tar.exe -a -c -f "$(winpath "$ZIP")" -C "$(winpath "$SRC")" host.json package.json src node_modules
else
  die "zip を作るコマンド（zip または tar.exe）がありません"
fi
az functionapp deployment source config-zip -g "$RG" -n "$FUNC_NAME" --src "$(winpath "$ZIP")" -o none

step "5/6 Web アプリの中継設定とアラート（Bicep 2回目）"
akey=$(function_key "$FUNC_NAME" alertRelay)
FEEDBACK_KEY=$(function_key "$FUNC_NAME" feedbackRelay)
[ -n "$akey" ] && [ -n "$FEEDBACK_KEY" ] || die "関数キーを取得できませんでした。少し待ってから、もう一度実行してください"
deploy_bicep "https://$FUNC_HOST/api/alertRelay?code=$akey" "$FEEDBACK_KEY"
unset akey FEEDBACK_KEY

step "6/6 結果を書く（$OUT_FILE）"
: > "$OUT_FILE"
chmod 600 "$OUT_FILE" 2>/dev/null || true
write_kv "$OUT_FILE" AZURE_CLIENT_ID "$DEPLOY_CID"
write_kv "$OUT_FILE" AZURE_ALERT_READER_CLIENT_ID "$READER_CID"
write_kv "$OUT_FILE" AZURE_TENANT_ID "$(az account show --query tenantId -o tsv)"
write_kv "$OUT_FILE" AZURE_SUBSCRIPTION_ID "$(az account show --query id -o tsv)"
write_kv "$OUT_FILE" AZURE_RESOURCE_GROUP "$RG"
write_kv "$OUT_FILE" AZURE_WEBAPP_NAME "$WEB_APP"
write_kv "$OUT_FILE" AZURE_LOG_WORKSPACE_ID "$WS_ID"
write_kv "$OUT_FILE" WEB_APP_HOST "$WEB_HOST"
write_kv "$OUT_FILE" FUNCTION_APP_NAME "$FUNC_NAME"
write_kv "$OUT_FILE" FUNCTION_APP_HOST "$FUNC_HOST"
write_kv "$OUT_FILE" KEY_VAULT_NAME "$KV_NAME"

cat >&2 <<EOF

完了しました。続けて行うこと：
  1. GitHub App の秘密鍵を Key Vault に入れる：scripts/azure-put-app-key.sh <秘密鍵ファイル>
  2. 通知先メールに届く「アクショングループに追加されました」のメールを確認する
  3. GitHub 側の設定：scripts/github-setup.sh
  4. アプリを配置する：GitHub の Actions で deploy を実行（main への push でも動く）
EOF
