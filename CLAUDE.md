# CLAUDE.md

@AGENTS.md

社内の共用備品を予約する Web アプリです。
issue を起点に AI（Claude）が「原因分析 → 実装計画 → PR作成 → レビュー・修正」を進め、人は要所で承認する開発フローで運用しています。

## 技術

- TypeScript / Next.js（App Router, `src/`, Tailwind CSS）
- テスト：vitest（`src/**/*.test.ts`）
- デプロイ・監視：Azure App Service ＋ Application Insights（予定）
- データ：現在はインメモリ保存（サーバー再起動で消える）

## 開発フロー（GitHub Actions）

入口はすべて issue に集約する。

- **WF1-1**：Azureアラート → 管理者が起票を承認 → アラート情報を整理して issue 化（予定）
- **WF1-2**：アプリのフィードバック → 解析して issue 化（予定）
- メンバーが issue を直接作成

その後：

- **WF2**：issue 解析 → 原因調査 → 実装計画（issue にコメント）
- **【承認】** 管理者が実装計画を確認し `claude` ラベルを付与
- **WF3**：実装して PR 作成
- **WF4**：PR レビュー ⇄ **WF5**：PR 修正（最大3回）
- **【承認】** 管理者が PR を承認・マージ

| WF | 起動タイミング | AIの権限 |
|---|---|---|
| WF2 | メンバーが issue を作成／`ai:analyze` ラベル | 読み取りのみ |
| WF3 | 人が `claude` ラベルを付与 | `claude/issue-N` ブランチへのコミット・push |
| WF4 | PR 作成・更新 | 読み取りのみ |
| WF5 | `ai:needs-fix` ラベル／メンバーの `/ai-fix` コメント | PR ブランチへのコミット・push |

### 安全策（public リポジトリ）

- AI が動くのは、write 権限以上のメンバー（`author_association` が OWNER / MEMBER / COLLABORATOR）が作った issue・PR・コメント、write 権限以上の人が付けたラベル、専用 GitHub App（`vars.AI_BOT_LOGIN`）の操作のときだけ
- ワークフローの `if:` 条件と `.github/actions/check-actor`（ラベルを付けた人の権限を API で確認）で判定し、`claude-code-action` 標準の権限チェックも効かせる
- 外部の人の issue・コメント、fork からの PR では AI を動かさない（外部の人の issue は、管理者が `ai:analyze` を付けたときだけ解析する）
- AI に渡す issue・コメントはワークフロー側で集め、write 権限以上の人と専用 App のものだけにしぼる。AI には `gh` コマンドを渡さない
- コメント投稿・ラベル操作・PR 作成は、AI ではなくワークフローのステップが行う
- 専用 App には Workflows 権限を与えない（AI は `.github/workflows` を変更できない）
- AI には `.github/` 配下を読ませない
- 顧客名・社内情報・キーをコードや issue に書かない。キーは GitHub Secrets のみ

## 設定

| 種類 | 名前 | 内容 |
|---|---|---|
| Secret | `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token` で発行した OAuth トークン（API キーに切り替える場合は `ANTHROPIC_API_KEY`） |
| Secret | `AI_APP_PRIVATE_KEY` | 専用 GitHub App の秘密鍵（.pem の中身） |
| Secret | `SLACK_WEBHOOK_URL` | 任意。Slack Incoming Webhook。未設定なら通知しない |
| Variable | `AI_APP_CLIENT_ID` | 専用 GitHub App の Client ID |
| Variable | `AI_BOT_LOGIN` | 専用 GitHub App のボット名（例 `xxx[bot]`）。AI のコミット作成者名にも使う |
| Variable | `AI_BOT_ID` | 専用 GitHub App のボットのユーザー ID。AI のコミット作成者（noreply メール）に使う |
| Variable | `CLAUDE_MODEL` | 任意。既定は `claude-sonnet-5-5` |

設定が足りないあいだは、AI ワークフローは警告を出してスキップする（失敗にはしない）。

| ラベル | 意味 |
|---|---|
| `alert:pending` | Azure アラートから起票、管理者の起票承認待ち（WF2 は動かない） |
| `ai:analyze` | 付けると WF2 が解析（外部の人の issue や再解析用） |
| `ai:plan-ready` | 実装計画ができた（承認待ち） |
| `claude` | 実装計画の承認 → WF3 |
| `ai:needs-fix` | AI レビューで要修正 → WF5 |
| `ai:review-ok` | AI レビュー OK（マージ承認待ち） |
| `ai:loop-limit` | 自動修正が上限（3回）に到達 |

ラベルは `scripts/setup-labels.sh` で作成する。

## 開発コマンド

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint
npm test        # vitest
npm run build
```
