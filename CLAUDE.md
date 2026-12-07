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
- 時刻は推測せず、実行環境で取得する（例：PowerShell `Get-Date -Format "yyyy-MM-dd HH:mm"`）

## 指示の受け取り方

- claude.ai側からの指示は、`進捗ログ.md` と同じフォルダの `指示.md` に書かれる（常に最新の指示だけ）
- ユーザーに「指示見て」と言われたら `指示.md` を読んで実行し、進捗ログに「指示 #番号 を受領」と書いてから作業する
- すでに受領済みの番号なら、やり直さずにその旨だけ返す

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
| Claudeの利用経路 | `anthropics/claude-code-action@v1`。**デモ段階はClaudeの契約（Team/Enterprise）のOAuthトークン**（`claude setup-token` で発行）。本格運用（お客様導入）では Anthropic APIキー または Microsoft Foundry に戻す |
| 通知 | デモ専用の無料Slackワークスペース ＋ Incoming Webhook |
| 承認 | GitHub上のラベル操作（3か所） |
| リポジトリ | `BTMAIZ/ai-driven-demo`（**public**。組織が無料プランのため、Branch Protection・CodeQL を使うには public が必要） |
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

### publicリポジトリ向けの安全策（WF2〜WF5共通）
- AIが動くのは、write権限以上のメンバー（`author_association` が OWNER / MEMBER / COLLABORATOR）が作ったissue・PR・コメント、write権限以上の人が付けたラベル、このデモ専用GitHub App（`vars.AI_BOT_LOGIN`）の操作のときだけ
- ワークフローの `if:` 条件と `.github/actions/check-actor`（ラベルを付けた人の権限をAPIで確認）の二重で判定し、さらに `claude-code-action` 標準の権限チェックも効かせる
- 外部の人のissue・コメント、forkからのPRではAIを動かさない（外部の人のissueは、管理者が `ai:analyze` を付けたときだけ解析する）
- AIに渡すissue・コメントはワークフロー側で集め、write権限以上の人と専用Appのコメントだけにしぼる。AIには `gh` コマンドを渡さない
- WF2・WF4のAIは読み取りのみ。コメント投稿・ラベル操作・PR作成はワークフローのステップが行う
- 専用Appには Workflows 権限を与えない（AIは `.github/workflows` を変更できない）
- お客様名・社内情報・キーをコードやissueに書かない。キーは GitHub Secrets のみ

### 承認
- 3か所ともラベル操作。ラベルを付けられる人はリポジトリ権限で管理者に絞る
- `claude` ラベル（実装計画の承認）は人が付けたときだけ有効（ボットが付けても WF3 は動かない）
- Slackボタンでの承認は第2段階（Azure Functionsが必要）

### Azureアラート → GitHub
- Azure Monitor アクショングループ → Azure Functions → GitHub API
- `alert:pending` ラベル付きでissue作成 → 管理者が承認ラベルに付け替え → WF1-1 → WF2

### 通知
- 各WFの最後にSlack通知（承認待ちはGitHubへのリンク付き）。Teamsに差し替えやすくしておく

## 6. 注意点

- **ワークフロー連鎖**：`GITHUB_TOKEN` で作ったissue/PRからは次のWFが起動しない → BTMAIZ組織の専用GitHub Appのトークンを使う（Contents / Issues / Pull requests）
- **プロンプトインジェクション**：外部FBの文章をAIが読む。WF2は読み取り専用、書き込みはWF3以降かつ承認後に限定
- **費用**：デモはClaude契約の利用枠を使う（従量課金なし）。本格運用でAPIキーにする場合は Anthropic Console で利用上限を設定する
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
- [ ] `claude setup-token` でOAuthトークンを発行し、Secret `CLAUDE_CODE_OAUTH_TOKEN` に登録（ユーザー）

## AIワークフローの設定

| 種類 | 名前 | 内容 |
|---|---|---|
| Secret | `CLAUDE_CODE_OAUTH_TOKEN` | デモ用。`claude setup-token` で発行したClaude契約のOAuthトークン（本格運用では `ANTHROPIC_API_KEY` か Foundry に切り替える） |
| Secret | `AI_APP_PRIVATE_KEY` | 専用GitHub Appの秘密鍵（.pem の中身） |
| Secret | `SLACK_WEBHOOK_URL` | 任意。Slack Incoming Webhook。未設定なら通知しない |
| Variable | `AI_APP_CLIENT_ID` | 専用GitHub AppのClient ID |
| Variable | `AI_BOT_LOGIN` | 専用GitHub Appのボット名（例 `xxx[bot]`）。AIのコミット作成者名にも使う |
| Variable | `AI_BOT_ID` | 専用GitHub AppのボットのユーザーID（`gh api "users/<ボット名をURLエンコード>" --jq .id`）。AIのコミット作成者（noreply メール）に使う |
| Variable | `CLAUDE_MODEL` | 任意。既定は `claude-sonnet-5-5` |

設定が足りないあいだは、AIワークフローは警告を出してスキップする（失敗にはしない）。

| ラベル | 意味 |
|---|---|
| `alert:pending` | Azureアラートから起票、管理者の起票承認待ち（WF2は動かない） |
| `ai:analyze` | 付けるとWF2が解析（外部の人のissueや再解析用） |
| `ai:plan-ready` | 実装計画ができた（承認待ち） |
| `claude` | 実装計画の承認 → WF3 |
| `ai:needs-fix` | AIレビューで要修正 → WF5 |
| `ai:review-ok` | AIレビューOK（マージ承認待ち） |
| `ai:loop-limit` | 自動修正が上限（3回）に到達 |

ラベルは `scripts/setup-labels.sh` で作成する。

## デモの運用

- 手順は [docs/demo.md](docs/demo.md)
- デモ前に Actions の「デモ用の状態に戻す」（`demo-reset.yml`）を実行し、作られたPRをマージする。`src/` が `demo-baseline` タグの状態に戻る
- `demo/` で始まるブランチのPRでは、AIレビュー（WF4）は動かない
- `src/` を変更したら `demo-baseline` タグも作り直す（docs/demo.md）
- AIレビュー（WF4）は、境界値のテストがない修正を request_changes にする。人からの修正依頼は PR に `/ai-fix ○○` とコメントする（WF5）

## 開発コマンド

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint
npm test        # vitest
npm run build
```
