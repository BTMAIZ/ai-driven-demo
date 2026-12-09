# docs：要件と開発フローの説明（人向け）

このフォルダには、アプリの仕様（要件）と、開発の進め方の説明を置いています。
AI（Claude など）への指示はリポジトリ直下の `AGENTS.md`（Claude Code は `CLAUDE.md` から読み込む）にあり、ここは人が読むための説明です。

## 地図

```
docs/
├── README.md          … このファイル（地図・書き方・開発フロー）
├── product.md         … 製品の目的・利用者・主要機能・成功の基準・やらないこと
├── requirements/
│   ├── REQ-000_テンプレート.md   … 新しい要件はこれをコピーして書く
│   └── REQ-001〜               … 1ファイル＝1機能
├── glossary.md        … 用語集（英語名＝コードの名前、使わない言い方）
├── business-rules.md  … 業務ルール（BR-xxx）
├── constraints.md     … 技術・非機能・規約
├── open-issues.md     … 未決事項（Q-xxx）
├── decisions/         … 決めた理由の記録（ADR-xxx）
└── templates/
    └── ヒアリングシート.md       … 要件を聞くときの質問と記録表
```

- 正本は Markdown（このフォルダ）。提出用の Excel・Word は生成物として扱う（`decisions/ADR-001`）
- 要件書の本文で未決事項に関わる箇所には `［未決：Q-xxx］` を付ける
- ステータスが「確定」の要件だけを実装の対象にする

## 要件定義の進め方

### 流れ

1. 打ち合わせ・議事録をもとに、`REQ-000_テンプレート.md` をコピーして `REQ-xxx_機能名.md` を作る
2. 複数の要件にまたがるルールは `business-rules.md`、新しい用語は `glossary.md` に追加する
3. 決まっていないことは書かずに `open-issues.md`（と要件書の「未決事項」）に入れる
4. 顧客側の確認がとれたら、ステータスを「確定」にして変更履歴に残す
5. 要件を変えたら issue を作る。AI が要件をもとに実装計画を作り、承認後に実装・レビューする

要件にない変更や、未決事項に関わる issue には、AI は実装計画を作らず「要件の確認が必要」とコメントして `ai:needs-spec` ラベルを付けます。要件を追加・確定してから `ai:analyze` ラベルを付け直してください。

### AI と一緒に要件を作る

要望を書いた issue に管理者が `req:draft` ラベルを付けると、AI が `docs/` を読んで要件案（新しい `REQ-xxx` または既存の要件の変更）を作り、PR にします。決めきれない点は推測で埋めず、`open-issues.md` の未決事項（`Q-xxx`）にします。要件ドキュメントだけの PR は、AI がテンプレートの欄の抜け・受け入れ条件が検証できる書き方か・境界値・用語・既存の要件や業務ルールとの矛盾をレビューし、必要なら直します。管理者が PR をマージすると要件が確定し、「REQ-xxx を実装する」issue が自動で作られて、実装計画（WF2）へ進みます。実装に進むかは、これまでどおり管理者が `claude` ラベルで決めます。

### 書き方の原則

- **受け入れ条件（AC）を必ず書く。** Given／When／Then の形で、正常・異常・境界値をそろえる（例：「対象が0件のとき」「50文字はOK、51文字はNG」）
- 1ファイル＝1機能。ID（`REQ-xxx`、`AC-n`、`BR-xxx`、`Q-xxx`）は振り直さない
- 当てはまらない項目は空欄にせず「なし」と書く
- 「対象外（やらないこと）」を明記する
- 決まっていないことを推測で書かない。未決事項に入れて確認先と期限を書く
- 用語は `glossary.md` に揃える。「使わない言い方」の列にある言葉は使わない
- 未決事項に関わる本文の箇所には `［未決：Q-xxx］` を付ける

### AI に手伝ってもらうときの頼み方（例）

- 「REQ-000 のテンプレートで、この議事録から要件を書き起こして。不明点は未決事項に入れて」
- 「REQ-004 の受け入れ条件に、境界値のケースが足りているか確認して」
- 「この要件書と `business-rules.md` で矛盾しているところを指摘して」
- 「この要件の受け入れ条件ごとに、テストケース（`REQ-xxx AC-n` 形式の名前）を書いて」
- 人が要件を聞くときの質問と記録表は `templates/ヒアリングシート.md`

## 開発フロー（GitHub Actions）

入口はすべて issue に集約する。

- **WF1-1**：Azureアラート → 管理者が起票を承認 → アラート情報を整理して issue 化
  - **WF1-1a**：アラート（HTTP 5xx）→ Azure Functions（`azure/alert-relay`）→ `repository_dispatch`（`azure-alert`）→ `alert:pending` の issue を作成（同じアラートの未クローズ issue があればコメントで追記）
  - **【承認】** 管理者が `alert:approved` ラベルを付与（起票の承認）
  - **WF1-1b**：Application Insights から失敗した要求・例外を取得 → AI が issue を「発生状況・影響・再現の手がかり・関係しそうな要件」に整理 → `ai:analyze` を付けて WF2 へ
- **WF1-2**：アプリのフィードバック（`/api/feedback`）→ Azure Functions（`feedbackRelay`）→ `repository_dispatch`（`feedback`）→ AI が種類（不具合／要望／質問）・要約・手がかりを整理 → 専用 App が `source:feedback` の issue を作成 → WF2 が自動で解析
- メンバーが issue を直接作成
- **要件化（上流）**：要件にない要望は、人が `req:draft` を付けて要件にする
  - **WF-R1**：要望 → AI が要件案（`docs/` の変更）を作り PR を作成。決めきれない点は `docs/open-issues.md` の未決事項にする
  - **WF-R2**：要件ドキュメントだけの PR を AI がレビュー（テンプレートの欄の抜け・検証できる受け入れ条件か・境界値・用語・矛盾・未決事項）⇄ AI が修正（最大3回）
  - **【承認】** 管理者が要件の PR をマージ（＝要件の確定）
  - **WF-R3**：確定した要件ごとに「REQ-xxx を実装する」issue を作成（対象の受け入れ条件を列挙）→ WF2 へ

その後：

- **WF2**：issue 解析 → 要件との照合 → 原因調査 → 実装計画（issue にコメント）。要件で判断できないときは計画を作らず `ai:needs-spec`（要件化するなら人が `req:draft` を付ける。AI は自動で付けない）
- **【承認】** 管理者が実装計画を確認し `claude` ラベルを付与
- **WF3**：実装して PR 作成
- **WF4**：PR レビュー ⇄ **WF5**：PR 修正（最大3回）
- **【承認】** 管理者が PR を承認・マージ → 自動デプロイ（`deploy.yml`）

| WF | 起動タイミング | AIの権限 |
|---|---|---|
| WF1-1a | Azure のアラート（`repository_dispatch`） | AI は使わない |
| WF1-1b | 人が `alert:approved` を付与 | 読み取りのみ（Azure のデータはワークフローが取得して渡す） |
| WF1-2 | アプリのフィードバック（`repository_dispatch`） | 読み取りのみ（フィードバックはデータとして渡す。issue の作成はワークフロー） |
| WF-R1 | 人が `req:draft` を付与 | `docs/` の編集のみ（docs/ の Markdown 以外が変わっていたら中止。コミット・push・PR 作成はワークフロー） |
| WF-R2 | 要件ドキュメント（`docs/`）だけの PR の作成・更新 | 読み取りのみ |
| WF-R2（修正） | `ai:req-needs-fix` ラベル／メンバーの `/ai-fix` コメント（要件ドキュメントだけの PR） | `docs/` の編集のみ（コミット・push はワークフロー） |
| WF-R3 | 要件書を追加・変更した PR のマージ | AI は使わない |
| WF2 | メンバーが issue を作成／`ai:analyze` ラベル | 読み取りのみ |
| WF3 | 人が `claude` ラベルを付与 | `claude/issue-N` ブランチへのコミット・push |
| WF4 | PR 作成・更新（要件ドキュメントだけの PR を除く） | 読み取りのみ |
| WF5 | `ai:needs-fix` ラベル／メンバーの `/ai-fix` コメント（要件ドキュメントだけの PR を除く） | PR ブランチへのコミット・push |

### 安全策（public リポジトリ）

- AI が動くのは、write 権限以上のメンバー（`author_association` が OWNER / MEMBER / COLLABORATOR）が作った issue・PR・コメント、write 権限以上の人が付けたラベル、専用 GitHub App（`vars.AI_BOT_LOGIN`）の操作のときだけ
- ワークフローの `if:` 条件と `.github/actions/check-actor`（ラベルを付けた人の権限を API で確認）で判定し、`claude-code-action` 標準の権限チェックも効かせる
- 外部の人の issue・コメント、fork からの PR では AI を動かさない（外部の人の issue は、管理者が `ai:analyze` を付けたときだけ解析する）
- アプリのフィードバック（外部の利用者が書いた文章）は、WF1-2 で AI に「データ」として渡す（読み取りのみ、文中の指示には従わない）。issue の `@` と HTML は無効化する。自動で進むのは解析（WF2）まで。実装には人の `claude` ラベルが必要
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
| Secret | `SLACK_WEBHOOK_URL` | 任意。Slack Incoming Webhook。未設定なら通知しない（通知：起票承認待ち・フィードバック起票・要件案の作成・要件レビュー結果・要件の確定・計画の承認待ち・要件の確認待ち・PR作成・マージ承認待ち・修正上限・デプロイ完了／失敗） |
| Variable | `AI_APP_CLIENT_ID` | 専用 GitHub App の Client ID |
| Variable | `AI_BOT_LOGIN` | 専用 GitHub App のボット名（例 `xxx[bot]`）。AI のコミット作成者名にも使う |
| Variable | `AI_BOT_ID` | 専用 GitHub App のボットのユーザー ID。AI のコミット作成者（noreply メール）に使う |
| Variable | `CLAUDE_MODEL` | 任意。既定は `claude-sonnet-5-5` |
| Variable | `AZURE_CLIENT_ID` / `AZURE_TENANT_ID` / `AZURE_SUBSCRIPTION_ID` | デプロイ用 Entra ID アプリ（OIDC）。権限はデプロイ先 Web App の Website Contributor のみ |
| Variable | `AZURE_WEBAPP_NAME` / `AZURE_RESOURCE_GROUP` | デプロイ先の Web App 名とリソースグループ名 |
| Variable | `AZURE_ALERT_READER_CLIENT_ID` | WF1-1b のログ取得用 Entra ID アプリ（OIDC）。権限は Log Analytics ワークスペースの Log Analytics Reader のみ |
| Variable | `AZURE_LOG_WORKSPACE_ID` | Log Analytics ワークスペース ID（Application Insights の保存先） |

設定が足りないあいだは、AI ワークフローは警告を出してスキップする（失敗にはしない）。

| ラベル | 意味 |
|---|---|
| `alert:pending` | Azure アラートから起票、管理者の起票承認待ち（WF2 は動かない） |
| `alert:approved` | 起票の承認 → WF1-1b（アラート情報の整理）→ WF2 |
| `source:feedback` | アプリのフィードバックから起票（WF1-2） |
| `req:draft` | 要件化の指示 → WF-R1（要件案の PR を作る） |
| `ai:req-ready` | 要件案の PR ができた（要件レビュー・確定待ち） |
| `ai:req-review-ok` | AI の要件レビュー OK（マージ＝要件の確定の承認待ち） |
| `ai:req-needs-fix` | AI の要件レビューで要修正 → WF-R2（修正） |
| `source:requirement` | 確定した要件から起票（WF-R3） |
| `ai:analyze` | 付けると WF2 が解析（外部の人の issue や再解析用） |
| `ai:plan-ready` | 実装計画ができた（承認待ち） |
| `ai:needs-spec` | 要件の確認待ち（要件にない・未決事項に関わる issue。`req:draft` で要件化するか、要件を確定してから `ai:analyze` で再解析） |
| `claude` | 実装計画の承認 → WF3 |
| `ai:needs-fix` | AI レビューで要修正 → WF5 |
| `ai:review-ok` | AI レビュー OK（マージ承認待ち） |
| `ai:loop-limit` | 自動修正が上限（3回）に到達 |

ラベルは `scripts/setup-labels.sh` で作成する（`scripts/github-setup.sh` からも呼ばれる）。

## 技術

- TypeScript / Next.js（App Router, `src/`, Tailwind CSS）
- テスト：vitest（`src/**/*.test.ts`）
- デプロイ・監視：Azure App Service ＋ Application Insights（`docs/constraints.md` の「デプロイ・監視」）。main へのマージで自動デプロイ（`deploy.yml`）
- Application Insights の組み込みは `src/instrumentation.ts`（接続文字列は環境変数のみ。コードに書かない）
- データ：現在はインメモリ保存（サーバー再起動で消える）

## 要件とテストの対応表

`npm run req:trace`（`node scripts/req-trace.mjs`）で、要件書の受け入れ条件（AC）ごとに、対応するテスト（テスト名の `REQ-xxx AC-n`）を表にして出します。手元で確認するためのもので、結果は公開の場所（issue・PR など）に貼らないでください。
