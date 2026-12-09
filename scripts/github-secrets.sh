#!/usr/bin/env bash
# GitHub の Secrets を、ファイルから入れる（値は画面に出さない・コピー&ペーストしない）
#
# 使い方: scripts/github-secrets.sh NAME=ファイル [NAME=ファイル ...]
#   例: scripts/github-secrets.sh AI_APP_PRIVATE_KEY=./app.private-key.pem CLAUDE_CODE_OAUTH_TOKEN=./token.txt
#
# 使う Secrets：
#   CLAUDE_CODE_OAUTH_TOKEN  claude setup-token で発行したトークン
#   AI_APP_PRIVATE_KEY       専用 GitHub App の秘密鍵（.pem）
#   SLACK_WEBHOOK_URL        Slack の Incoming Webhook の URL（任意）
#
# 入れ終わったら、元のファイルは削除する（ごみ箱も空にする）
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"
load_env
need GITHUB_REPO

[ "$#" -gt 0 ] || die "NAME=ファイル を指定してください"
for pair in "$@"; do
  name="${pair%%=*}"; file="${pair#*=}"
  case "$name" in
    CLAUDE_CODE_OAUTH_TOKEN|AI_APP_PRIVATE_KEY|SLACK_WEBHOOK_URL) ;;
    *) die "想定外の名前です：$name" ;;
  esac
  [ -s "$file" ] || die "ファイルがないか空です：$file"
  if [ "$name" = AI_APP_PRIVATE_KEY ]; then
    gh secret set "$name" --repo "$GITHUB_REPO" < "$file"
  else
    # 1行の値は、末尾の改行を除いて入れる
    tr -d '\r\n' < "$file" | gh secret set "$name" --repo "$GITHUB_REPO"
  fi
  info "$name を設定しました"
done
