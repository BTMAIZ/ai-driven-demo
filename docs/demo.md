# デモの手順

## デモを始める前（毎回）

1. **デモ用の状態に戻す**
   - GitHub の Actions タブ →「デモ用の状態に戻す」→ Run workflow（または `gh workflow run demo-reset.yml -R BTMAIZ/ai-driven-demo`）
   - 作成されたPR「デモ用の状態に戻す」を、CIが通ったら承認・マージする
   - 「すでにデモ用の状態です」と出た場合は、PRは作られない（そのまま始めてよい）
2. 前回のデモで作った issue・PR が開いたままなら閉じておく
3. Actions の Secrets / Variables がそろっていることを確認する（[CLAUDE.md](../CLAUDE.md) の「AIワークフローの設定」）

## デモ中の操作（入口：ユーザーが issue を作る）

1. ユーザー役が、画面で起きた不具合を issue に書く（再現手順と期待する動作。原因は書かない）
2. 約1分で AI（WF2）が原因と実装計画を issue にコメントし、`ai:plan-ready` が付く
3. **【承認1】** 管理者が計画を読み、`claude` ラベルを付ける
4. 約1〜2分で AI（WF3）が実装して PR を作る → AIレビュー（WF4）と CI が自動で走る
5. AIレビューの結果
   - 問題なし → `ai:review-ok` が付く
   - 修正が必要 → AI（WF5）が自動で修正し、再レビュー（最大3回）
   - 人から修正を頼みたいとき → PR に `/ai-fix ○○してください` とコメントすると WF5 が動く
6. **【承認2】** 管理者が PR を確認し、承認・マージする（issue は自動で閉じる）

## `demo-baseline` タグを作り直すとき

アプリ本体（`src/`）を変更したら、デモ用の状態もそれに合わせる必要がある。

1. main の最新から作業ブランチを作り、デモ用の変更を当て直す（変更内容は社内の進捗ログを参照）
2. `npm run lint` / `npm test` / `npm run build` が通ることを確認する
3. コミットして `git tag -f demo-baseline` → `git push -f origin demo-baseline`（作業ブランチ自体は push しない）
