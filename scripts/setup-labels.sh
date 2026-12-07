#!/usr/bin/env bash
# AIワークフローで使うラベルを作成・更新する（何度実行してもよい）
# 使い方: scripts/setup-labels.sh [owner/repo]
set -euo pipefail
REPO="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

label() {
  gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force
}

label "alert:pending"  "D93F0B" "【承認待ち】Azureアラートから自動起票。管理者が確認して起票を承認する"
label "ai:analyze"     "C5DEF5" "付けるとAIがissueを解析して実装計画をコメントする（WF2）"
label "ai:plan-ready"  "FBCA04" "【承認待ち】AIの実装計画ができた。OKなら claude ラベルを付ける"
label "claude"         "D97757" "【承認】実装計画を承認。AIが実装してPRを作る（WF3）"
label "ai:needs-fix"   "E99695" "AIレビューで修正が必要。AIが自動で修正する（WF5）"
label "ai:review-ok"   "0E8A16" "【承認待ち】AIレビューOK。管理者が確認してマージする"
label "ai:loop-limit"  "B60205" "AIの自動修正が上限に達した。人が対応する"
