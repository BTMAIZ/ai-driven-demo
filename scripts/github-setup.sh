#!/usr/bin/env bash
# GitHub リポジトリの設定（何度実行してもよい）
#
# 前提：gh auth login 済み（リポジトリの管理者）、scripts/azure-setup.sh 実行済み（infra/.env.out がある）
# 設定：infra/.env と infra/.env.out
#
# 行うこと：
#   - マージ方法（squash のみ・マージ後にブランチを削除）
#   - セキュリティ（シークレットスキャン・プッシュ保護・Dependabot）
#   - Actions の既定の権限（読み取りのみ・PR の承認はさせない）
#   - main の保護（PR 必須・承認 1・CI 必須・会話の解決）
#   - ラベル
#   - Variables
# Secrets は scripts/github-secrets.sh で入れる（値はファイルから。画面に出さない）
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need GITHUB_REPO GITHUB_APP_CLIENT_ID GITHUB_APP_SLUG \
  AZURE_CLIENT_ID AZURE_TENANT_ID AZURE_SUBSCRIPTION_ID AZURE_RESOURCE_GROUP \
  AZURE_WEBAPP_NAME AZURE_ALERT_READER_CLIENT_ID AZURE_LOG_WORKSPACE_ID
R="$GITHUB_REPO"

step "1/6 マージ方法"
gh repo edit "$R" --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false \
  --delete-branch-on-merge --enable-auto-merge=false

step "2/6 セキュリティ"
gh api -X PATCH "repos/$R" --silent --input - <<'EOF'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
EOF
gh api -X PUT "repos/$R/vulnerability-alerts" --silent
gh api -X PUT "repos/$R/automated-security-fixes" --silent

step "3/6 Actions の既定の権限"
gh api -X PUT "repos/$R/actions/permissions/workflow" --silent \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false

step "4/6 main の保護"
gh api -X PUT "repos/$R/branches/main/protection" --silent --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["build", "analyze (javascript-typescript)", "analyze (actions)"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true
  },
  "restrictions": null,
  "required_conversation_resolution": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
EOF

step "5/6 ラベル"
"$ROOT/scripts/setup-labels.sh" "$R" >/dev/null

step "6/6 Variables"
BOT_LOGIN="${GITHUB_APP_SLUG}[bot]"
BOT_ID=$(gh api "users/${BOT_LOGIN}" --jq .id)
set_var() { gh variable set "$1" --repo "$R" --body "$2"; }
set_var AI_APP_CLIENT_ID "$GITHUB_APP_CLIENT_ID"
set_var AI_BOT_LOGIN "$BOT_LOGIN"
set_var AI_BOT_ID "$BOT_ID"
set_var AZURE_CLIENT_ID "$AZURE_CLIENT_ID"
set_var AZURE_TENANT_ID "$AZURE_TENANT_ID"
set_var AZURE_SUBSCRIPTION_ID "$AZURE_SUBSCRIPTION_ID"
set_var AZURE_RESOURCE_GROUP "$AZURE_RESOURCE_GROUP"
set_var AZURE_WEBAPP_NAME "$AZURE_WEBAPP_NAME"
set_var AZURE_ALERT_READER_CLIENT_ID "$AZURE_ALERT_READER_CLIENT_ID"
set_var AZURE_LOG_WORKSPACE_ID "$AZURE_LOG_WORKSPACE_ID"

cat >&2 <<EOF

完了しました。続けて行うこと：
  - Secrets を入れる：scripts/github-secrets.sh
      CLAUDE_CODE_OAUTH_TOKEN（claude setup-token）／AI_APP_PRIVATE_KEY（.pem）／SLACK_WEBHOOK_URL（任意）
  - GitHub App をこのリポジトリにインストールする（Only select repositories）
EOF
