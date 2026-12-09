#!/usr/bin/env bash
# GitHub App の秘密鍵（.pem）を Key Vault に入れる（中身は画面に出さない）
#
# 使い方: scripts/azure-put-app-key.sh <秘密鍵ファイル>
#
# - 自分に「Key Vault シークレット責任者」を一時的に付け、入れ終わったら外す（失敗しても外す）
# - 入れたあと、中継用 Functions を再起動して新しい鍵を読み込ませる
# - 秘密鍵ファイルは、GitHub の Secrets（AI_APP_PRIVATE_KEY）にも入れたら削除する（ごみ箱も空にする）
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need RG KEY_VAULT_NAME FUNCTION_APP_NAME

PEM="${1:-}"
[ -n "$PEM" ] && [ -f "$PEM" ] || die "秘密鍵ファイルを指定してください"
head -n 1 "$PEM" | grep -q 'BEGIN .*PRIVATE KEY' || die "秘密鍵ファイルの形式ではありません"

SECRETS_OFFICER=b86a8fe4-44ce-4948-aee5-eccb2c155cd7
ME=$(az ad signed-in-user show --query id -o tsv)
KV_ID=$(az keyvault show -n "$KEY_VAULT_NAME" --query id -o tsv)

remove_role() {
  az role assignment delete --assignee "$ME" --role "$SECRETS_OFFICER" --scope "$KV_ID" -o none 2>/dev/null || true
  info "一時的な権限を外しました"
  rm -rf "$TMP_DIR"
}
trap remove_role EXIT

step "1/3 一時的な権限（Key Vault シークレット責任者）を付ける"
az role assignment create --assignee-object-id "$ME" --assignee-principal-type User \
  --role "$SECRETS_OFFICER" --scope "$KV_ID" -o none

step "2/3 秘密鍵を入れる（権限が反映されるまで待つことがある）"
ok=""
for i in $(seq 1 12); do
  if az keyvault secret set --vault-name "$KEY_VAULT_NAME" -n github-app-private-key \
       --file "$(winpath "$PEM")" -o none 2>/dev/null; then
    ok=1; break
  fi
  sleep 10
done
[ -n "$ok" ] || die "Key Vault に入れられませんでした（権限の反映待ちの可能性。少し待ってから再実行）"

step "3/3 中継用 Functions を再起動"
az functionapp restart -g "$RG" -n "$FUNCTION_APP_NAME" -o none
info "完了。秘密鍵ファイルは GitHub の Secrets に入れたら削除してください"
