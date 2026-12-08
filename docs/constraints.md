# 制約（技術・非機能・規約）

全要件に共通する条件。要件書の「非機能要件」には、その機能だけの条件を書く。

## 技術

| 項目 | 内容 |
|---|---|
| 言語・フレームワーク | TypeScript / Next.js（App Router、`src/` 配下） |
| 画面 | React（クライアントコンポーネント）、Tailwind CSS |
| API | Next.js の Route Handler（`src/app/api/**/route.ts`） |
| データ保存 | サーバーのメモリ上（再起動で消える）。データベースは使わない |
| テスト | vitest（`src/**/*.test.ts`） |
| 実行環境 | Azure App Service（Linux、Node.js 24 LTS）。Next.js の standalone 出力（`server.js`）で起動する |

## デプロイ・監視

| 項目 | 内容 |
|---|---|
| デプロイ | main へのマージで GitHub Actions（`deploy.yml`）が lint・テスト・ビルドを行い、合格したら App Service へデプロイする。Azure への認証は OIDC（キーを使わない） |
| 監視 | Application Insights（Log Analytics ワークスペースベース）。サーバー側の要求・失敗した要求・例外を記録する。接続文字列は App Service のアプリ設定 `APPLICATIONINSIGHTS_CONNECTION_STRING` だけに置く（未設定なら送信しない） |
| 死活監視 | `GET /api/health` が `{"status":"ok"}`（HTTP 200）を返す。App Service のヘルスチェックが使う |
| アラート | 失敗した要求（HTTP 5xx）が5分間に1件以上で、管理者にメールで通知し、GitHub に「起票承認待ち」（`alert:pending`）の issue を作る（WF1-1） |
| アラートの中継 | Azure Functions（`azure/alert-relay`）が共通アラートスキーマを受け取り、GitHub の `repository_dispatch`（`azure-alert`）を送る。GitHub への認証は専用 GitHub App（秘密鍵は Key Vault、トークンは対象リポジトリだけ・contents: write だけ・1時間で失効）。送る内容はアラートルール名・発生時刻・重大度・対象リソース名だけ |
| フィードバックの中継 | アプリ（`/api/feedback`）は、Azure Functions（`azure/alert-relay` の `feedbackRelay`）に関数キーを付けて送る。アプリは GitHub のトークンを持たない。関数キーと URL は App Service のアプリ設定 `FEEDBACK_RELAY_KEY`・`FEEDBACK_RELAY_URL` だけに置く。Functions が `repository_dispatch`（`feedback`）を送り、WF1-2 が issue にする。Functions 側でも、アプリの制限（REQ-004）とは別に、全体で1時間に30回までの予備の制限をかける（インスタンスごとに数えるため目安） |
| 通知 | GitHub Actions から Slack の Incoming Webhook（Secret `SLACK_WEBHOOK_URL`）に通知する。未設定なら通知しない |
| ログの取得 | 起票の承認（`alert:approved`）後、GitHub Actions が OIDC で Log Analytics ワークスペースを読み取る（Log Analytics Reader のみ）。クライアント IP など個人を特定できる情報は取得しない |
| OIDC の設定 | Entra ID のフェデレーション資格情報のサブジェクトは、GitHub が発行する ID 付きの形式（`repo:<owner>@<owner_id>/<repo>@<repo_id>:ref:refs/heads/main`）で登録する。`repo:<owner>/<repo>:...` の形式では一致せずログインに失敗する |
| 費用 | リソースグループに月額の予算アラートを設定する |

## 非機能

| 項目 | 内容 |
|---|---|
| 認証・権限 | ログインはない。すべての利用者が同じ操作をできる |
| 日付 | `YYYY-MM-DD` 形式の文字列で扱う。画面の初期値は利用者のブラウザの現在日 |
| 表示言語 | 日本語 |
| エラー表示 | 入力の誤りは理由を表示する。想定外のエラーは「システムエラーが発生しました。管理者に連絡してください。」と表示する |
| 秘密情報 | トークン・キーはコードやリポジトリに書かない。サーバーの環境変数か GitHub Secrets で管理する |

## 規約

- 型名・変数名・関数名は `docs/glossary.md` の英語名に揃える
- テスト名に要件IDと受け入れ条件IDを入れる（例：`REQ-002 AC-5: 終了日が開始日より前ならエラー`）
- 画面の文言・エラーメッセージは、要件書に書かれたとおりにする
- `npm run lint` / `npm test` / `npm run build` がすべて通ること
