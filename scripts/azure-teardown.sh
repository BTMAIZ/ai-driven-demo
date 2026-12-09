#!/usr/bin/env bash
# Azure の環境を止める・再開する・削除する
#
# 使い方:
#   scripts/azure-teardown.sh stop     Web アプリと Functions を止め、アラートを無効にする（リソースは残る）
#   scripts/azure-teardown.sh start    stop したものを元に戻す
#   scripts/azure-teardown.sh delete   すべて削除する（リソースグループ・Key Vault の完全削除・Entra ID アプリ・予算）
#        --yes を付けると確認を省く
#        SUBSCRIPTION_BUDGET=<名前> を付けると、サブスクリプション全体の予算も消す（手作業で作った環境向け）
#
# 注意：stop しても App Service プラン（B1）の料金は続く。料金を止めるには delete する
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need RG

MODE="${1:-}"; YES="${2:-}"
ALERT_RULE=alert-http5xx

alert_enabled() {
  az resource update -g "$RG" -n "$ALERT_RULE" --resource-type Microsoft.Insights/scheduledQueryRules \
    --set "properties.enabled=$1" -o none 2>/dev/null || info "アラートが見つかりません（スキップ）"
}

case "$MODE" in
  stop)
    need AZURE_WEBAPP_NAME FUNCTION_APP_NAME
    step "アラートを無効にする"; alert_enabled false
    step "Web アプリを止める"; az webapp stop -g "$RG" -n "$AZURE_WEBAPP_NAME" -o none
    step "Functions を止める"; az functionapp stop -g "$RG" -n "$FUNCTION_APP_NAME" -o none
    info "止めました（B1 の料金は続きます）"
    ;;

  start)
    need AZURE_WEBAPP_NAME FUNCTION_APP_NAME
    step "Functions を起動"; az functionapp start -g "$RG" -n "$FUNCTION_APP_NAME" -o none
    step "Web アプリを起動"; az webapp start -g "$RG" -n "$AZURE_WEBAPP_NAME" -o none
    step "アラートを有効にする"; alert_enabled true
    info "起動しました。/api/health が ok を返すか確認してください"
    ;;

  delete)
    if [ "$YES" != "--yes" ]; then
      printf '削除するリソースグループ名を入力してください（%s）: ' "$RG" >&2
      read -r answer
      [ "$answer" = "$RG" ] || die "名前が一致しないため中止しました"
    fi

    step "1/5 予算"
    az consumption budget delete --budget-name "budget-$BASE_NAME" --resource-group "$RG" -o none 2>/dev/null \
      && info "削除しました（リソースグループの予算）" || info "リソースグループの予算はありません"
    # 手作業で作った環境では、サブスクリプション全体の予算にしていることがある。
    # 同じ名前の別の予算を消さないよう、SUBSCRIPTION_BUDGET に名前を指定したときだけ消す
    if [ -n "${SUBSCRIPTION_BUDGET:-}" ]; then
      az consumption budget delete --budget-name "$SUBSCRIPTION_BUDGET" -o none 2>/dev/null \
        && info "削除しました（サブスクリプションの予算：$SUBSCRIPTION_BUDGET）" \
        || info "サブスクリプションの予算 $SUBSCRIPTION_BUDGET はありません"
    fi

    step "2/5 Log Analytics（論理削除にせず、すぐ削除する）"
    az monitor log-analytics workspace delete -g "$RG" -n "log-$BASE_NAME" --force --yes -o none 2>/dev/null \
      || info "見つかりません（スキップ）"

    step "3/5 リソースグループ（数分かかる）"
    if az group exists -n "$RG" | grep -qx true; then
      az group delete -n "$RG" --yes
    else
      info "ありません（スキップ）"
    fi

    step "4/5 Key Vault の完全削除（論理削除のままだと、同じ名前で作り直せない）"
    if [ -z "${KEY_VAULT_NAME:-}" ]; then
      info "KEY_VAULT_NAME が分からないため、スキップします（az keyvault list-deleted で確認して purge）"
    elif az keyvault list-deleted --resource-type vault --query "[].name" -o tsv | grep -qx "$KEY_VAULT_NAME"; then
      az keyvault purge -n "$KEY_VAULT_NAME" -o none && info "完全削除：$KEY_VAULT_NAME"
    else
      info "論理削除された $KEY_VAULT_NAME はありません"
    fi

    step "5/5 GitHub Actions 用の Entra ID アプリ"
    for name in "$DEPLOY_APP_NAME" "$READER_APP_NAME"; do
      appid=$(az ad app list --display-name "$name" --query "[0].appId" -o tsv)
      if [ -n "$appid" ]; then
        az ad app delete --id "$appid" && info "削除しました：$name"
      else
        info "ありません：$name"
      fi
    done

    rm -f "$OUT_FILE"
    cat >&2 <<EOF

削除しました。残っていないか確認すること：
  - Azure ポータルの「コストの管理」で、このリソースグループの費用が止まっていること（翌日以降に反映）
  - GitHub 側：scripts/github-teardown.sh、GitHub App の秘密鍵の失効
EOF
    ;;

  *)
    die "使い方: $0 stop|start|delete [--yes]"
    ;;
esac
