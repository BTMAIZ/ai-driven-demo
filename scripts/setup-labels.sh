#!/usr/bin/env bash
# AIワークフローで使うラベルを作成・更新する（何度実行してもよい）
# 使い方: scripts/setup-labels.sh [owner/repo]
set -euo pipefail
REPO="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"

label() {
  gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force
}

label "alert:pending"  "D93F0B" "【承認待ち】Azureアラートから自動起票。管理者が確認して起票を承認する"
label "alert:approved" "0E8A16" "【承認】起票を承認。AIがアラート情報（失敗した要求・例外）を整理し、解析（WF2）へ進める"
label "source:feedback" "BFDADC" "アプリのフィードバックから起票（WF1-2）"
label "source:requirement" "BFD4F2" "確定した要件から起票（WF-R3）"
label "req:draft"      "1D76DB" "付けるとAIが要望を要件案（docs/ の変更）のPRにする（WF-R1）"
label "ai:req-ready"   "C2E0C6" "要件案のPRができた（要件レビュー・確定待ち）"
label "ai:req-review-ok" "0E8A16" "【承認待ち】AIの要件レビューOK。管理者がマージすると要件が確定する"
label "ai:req-needs-fix" "E99695" "AIの要件レビューで修正が必要。AIが自動で修正する（WF-R2）"
label "ai:analyze"     "C5DEF5" "付けるとAIがissueを解析して実装計画をコメントする（WF2）"
label "ai:plan-ready"  "FBCA04" "【承認待ち】AIの実装計画ができた。OKなら claude ラベルを付ける"
label "ai:needs-spec" "D4C5F9" "要件の確認待ち。req:draft で要件化するか、要件を確定してから ai:analyze を付け直す"
label "claude"         "D97757" "【承認】実装計画を承認。AIが実装してPRを作る（WF3）"
label "ai:needs-fix"   "E99695" "AIレビューで修正が必要。AIが自動で修正する（WF5）"
label "ai:review-ok"   "0E8A16" "【承認待ち】AIレビューOK。管理者が確認してマージする"
label "ai:loop-limit"  "B60205" "AIの自動修正が上限に達した。人が対応する"
