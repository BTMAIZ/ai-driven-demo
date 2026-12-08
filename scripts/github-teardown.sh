#!/usr/bin/env bash
# GitHub 側の AI ワークフローを止める・再開する・片付ける
#
# 使い方:
#   scripts/github-teardown.sh stop              ワークフローを無効にし、Secrets を削除する
#   scripts/github-teardown.sh start             ワークフローを有効に戻す（Secrets は github-secrets.sh で入れ直す）
#   scripts/github-teardown.sh delete            stop に加えて、Variables も削除する
#   scripts/github-teardown.sh delete --archive  さらにリポジトリをアーカイブ（読み取り専用）にする
#
# 手作業で行うこと（スクリプトではできない）：
#   - GitHub App の秘密鍵の失効（App の設定 → Private keys → Delete）
#   - GitHub App のアンインストール・削除
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need GITHUB_REPO
R="$GITHUB_REPO"
MODE="${1:-}"; OPT="${2:-}"

SECRETS="CLAUDE_CODE_OAUTH_TOKEN AI_APP_PRIVATE_KEY SLACK_WEBHOOK_URL"
VARIABLES="AI_APP_CLIENT_ID AI_BOT_ID AI_BOT_LOGIN AZURE_CLIENT_ID AZURE_TENANT_ID AZURE_SUBSCRIPTION_ID AZURE_RESOURCE_GROUP AZURE_WEBAPP_NAME AZURE_ALERT_READER_CLIENT_ID AZURE_LOG_WORKSPACE_ID"

workflows() { gh workflow list --repo "$R" --all --json id --jq '.[].id'; }

stop() {
  step "ワークフローを無効にする"
  for id in $(workflows); do gh workflow disable "$id" --repo "$R" 2>/dev/null || true; done
  step "Secrets を削除"
  for s in $SECRETS; do
    gh secret delete "$s" --repo "$R" 2>/dev/null && info "削除：$s" || info "ありません：$s"
  done
}

case "$MODE" in
  stop) stop ;;
  start)
    step "ワークフローを有効にする"
    for id in $(workflows); do gh workflow enable "$id" --repo "$R" 2>/dev/null || true; done
    info "Secrets を scripts/github-secrets.sh で入れ直してください"
    ;;
  delete)
    stop
    step "Variables を削除"
    for v in $VARIABLES; do
      gh variable delete "$v" --repo "$R" 2>/dev/null && info "削除：$v" || info "ありません：$v"
    done
    if [ "$OPT" = "--archive" ]; then
      step "リポジトリをアーカイブ"
      gh repo archive "$R" --yes
    fi
    info "GitHub App の秘密鍵の失効・アンインストールは、GitHub の画面で行ってください"
    ;;
  *) die "使い方: $0 stop|start|delete [--archive]" ;;
esac
