# CLAUDE.md：AI駆動開発デモ

@AGENTS.md

このリポジトリは「AI駆動開発」の社外向けデモ（営業・提案用）です。
引き継ぎメモ（`引き継ぎメモ_AI駆動デモ.md`）の内容をここに移しました。**今後はこのファイルとGitHubが正本**です。

## 進捗ログのルール（必ず守る）

claude.ai側の会話（壁打ち・設計担当）と状況を共有するため：

- 引き継ぎメモと同じフォルダ（ユーザーのOneDrive上の「AI駆動」フォルダ直下）の `進捗ログ.md` に、**作業の区切りごと・ユーザーに返答するたびに末尾へ追記**する（既存の内容は消さない）
- 各エントリの形式：
  ```
  ## YYYY-MM-DD HH:MM
  - やったこと：
  - 決めたこと：
  - 確認してほしいこと・質問：
  - 次にやること：
  ```
- 決定事項が変わったら、このファイルも更新する

## 1. 目的

issue起点でAIが「原因分析 → 実装計画 → PR作成 → レビュー・修正」までを回し、
人は要所の承認だけを行う仕組みを、**一気通貫で動くデモ**として作る。

## 2. 決定事項

| 項目 | 決定内容 |
|---|---|
| 到達点 | 社外向けデモ |
| 対象アプリ | デモ用サンプルアプリ（社内備品の予約アプリ） |
| 技術 | TypeScript / Next.js（App Router, `src/`, Tailwind CSS） |
| デプロイ・監視 | Azure App Service ＋ Application Insights |
| Claudeの利用経路 | Anthropic API（`anthropics/claude-code-action@v1`） |
| 通知 | デモ専用の無料Slackワークスペース ＋ Incoming Webhook |
| 承認 | GitHub上のラベル操作（3か所） |
| リポジトリ | `BTMAIZ/ai-driven-demo` |
| 作業分担 | claude.ai＝壁打ち・設計・デモ台本／Claude Code＝実装 |

## 3. ワークフロー

入口は3つで、どれもissueに集約される。

- **WF1-1**：Azureアラート発火 → **【承認】管理者が起票を承認** → アラート情報を整理してissue化
- **WF1-2**：ユーザーがアプリからフィードバック送信 → FBを解析してissue化
- **ユーザーが直接issueを作成**

その後：

- **WF2**：issue解析 → 原因調査 → 実装計画（issueにコメント）
- **【承認】管理者が実装計画を承認** → `claude` ラベルを付与
- **WF3**：PR作成
- **WF4**：PRレビュー ⇄ **WF5**：PR修正（最大3回）
- **【承認】管理者がPRを承認**（マージ）→ 自動デプロイ

## 4. デモ構成

- 備品予約アプリをAzure App Serviceにデプロイし、Application Insightsで監視
- 画面に「フィードバック」ボタン → WF1-2の入口
- わざとバグを仕込んだ機能 → エラーでAzureアラート → WF1-1の入口
- GitHub上で人がissueを立てる → 3つ目の入口
- デモ（10〜15分）：障害発生 → Slack通知 → 承認 → AI分析 → 承認 → AIがPR作成・レビュー・修正 → マージ → 自動デプロイ → 復旧
- AI処理は数分かかるため、本番用に録画バックアップを用意する

## 5. 実装方針

### AIの権限はWFごとに段階的に絞る

| WF | 起動タイミング | AIの権限 |
|---|---|---|
| WF1-1 | 管理者がアラートissueに承認ラベルを付けたとき | issueの編集のみ |
| WF1-2 | アプリからFBが送られたとき（`repository_dispatch`） | issueの作成のみ |
| WF2 | issueが作られたとき | **読み取り＋コメントのみ** |
| WF3 | 管理者が `claude` ラベルを付けたとき | ブランチ作成・PR作成 |
| WF4/5 | PR作成時／修正依頼時 | レビュー・追加コミット（ループ最大3回） |

### 承認
- 3か所ともラベル操作。ラベルを付けられる人はリポジトリ権限で管理者に絞る
- Slackボタンでの承認は第2段階（Azure Functionsが必要）

### Azureアラート → GitHub
- Azure Monitor アクショングループ → Azure Functions → GitHub API
- `alert:pending` ラベル付きでissue作成 → 管理者が承認ラベルに付け替え → WF1-1 → WF2

### 通知
- 各WFの最後にSlack通知（承認待ちはGitHubへのリンク付き）。Teamsに差し替えやすくしておく

## 6. 注意点

- **ワークフロー連鎖**：`GITHUB_TOKEN` で作ったissue/PRからは次のWFが起動しない → BTMAIZ組織の専用GitHub Appのトークンを使う（Contents / Issues / Pull requests）
- **プロンプトインジェクション**：外部FBの文章をAIが読む。WF2は読み取り専用、書き込みはWF3以降かつ承認後に限定
- **費用**：APIキーにAnthropic Consoleで利用上限を設定
- **無限ループ防止**：WF4/5に回数上限
- **他社資料**：構成は参考のみ。ロゴ・文言・図は使わない

## 7. 進め方

1. 土台：リポジトリ作成、Branch Protection・Dependabot・CodeQL
2. 中核：サンプルアプリ ＋ WF2〜WF5
3. 入口追加：WF1-2（FBボタン）とユーザーissue
4. 入口追加：WF1-1（Azureアラート連携）
5. 仕上げ：Slack通知、LLMOps・コスト可視化、デモ台本と録画

## 8. 未決事項

- [ ] デモ用Slackワークスペースの作成（ユーザー）
- [ ] BTMAIZ組織での専用GitHub App作成（ユーザー）
- [ ] Anthropic APIキーの発行と利用上限の設定（ユーザー）

## 開発コマンド

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint
npm run build
```
