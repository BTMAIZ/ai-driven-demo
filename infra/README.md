# 環境の構築と撤去

Azure と GitHub の環境を、コードとスクリプトで作り直せるようにしたもの。
サブスクリプション ID・テナント ID・メールアドレス・キーはリポジトリに置かない（`infra/.env` と `infra/.env.out` はコミットしない）。

## ファイル

| ファイル | 内容 |
|---|---|
| `infra/main.bicep` | Azure のリソース（Web アプリ・監視・中継用 Functions・Key Vault・権限・アラート・予算） |
| `infra/env.example` | 設定のひな形。`infra/.env` にコピーして使う |
| `scripts/azure-setup.sh` | Entra ID アプリ → Bicep → Functions のコード配置 → 中継設定とアラート（何度実行してもよい） |
| `scripts/azure-put-app-key.sh` | GitHub App の秘密鍵を Key Vault に入れる（一時的な権限を付けて、入れたら外す） |
| `scripts/github-app-create.sh` | 専用 GitHub App をマニフェストから作る |
| `scripts/github-setup.sh` | リポジトリの設定・main の保護・ラベル・Variables |
| `scripts/github-secrets.sh` | Secrets をファイルから入れる（値は画面に出さない） |
| `scripts/azure-teardown.sh` | `stop`／`start`／`delete` |
| `scripts/github-teardown.sh` | `stop`／`start`／`delete [--archive]` |

## 構築の順番

前提：`az login`、`gh auth login`（リポジトリの管理者）、Node.js 24、Bash（Windows では Git Bash）。

1. `cp infra/env.example infra/.env` → 値を入れる
2. `scripts/github-app-create.sh <Organization> <App 名> <リポジトリの外の保存先.pem>` → 表示された Client ID・slug を `infra/.env` に書く → App をこのリポジトリだけにインストール
3. `scripts/azure-setup.sh`
4. `scripts/azure-put-app-key.sh <.pem>`
5. 通知先メールに届く、アクショングループの確認メールのリンクを押す
6. `scripts/github-setup.sh`
7. `scripts/github-secrets.sh AI_APP_PRIVATE_KEY=<.pem> CLAUDE_CODE_OAUTH_TOKEN=<ファイル> [SLACK_WEBHOOK_URL=<ファイル>]` → 元のファイルを削除
8. Actions の deploy を実行 → `https://<Web アプリ>/api/health` が `{"status":"ok"}` を返すことを確認

## 撤去

- 止めるだけ：`scripts/azure-teardown.sh stop`、`scripts/github-teardown.sh stop`（B1 の料金は続く）
- すべて削除：`scripts/azure-teardown.sh delete`、`scripts/github-teardown.sh delete`、GitHub App の秘密鍵の失効とアンインストール（画面で行う）

## 注意

- App Service B1 は、リージョンによって割り当て（クォータ）が 0 のことがある。作成で失敗したら `LOCATION` を変える
- GitHub Actions の OIDC の subject は、このリポジトリでは `repo:<owner>@<ID>/<repo>@<ID>:ref:refs/heads/main` の形。ログインで AADSTS700213 が出たら、エラーに出ている subject を `OIDC_SUBJECT` に入れて `azure-setup.sh` を再実行する
- Key Vault は削除しても 7 日間は論理削除で残り、同じ名前で作り直せない。`azure-teardown.sh delete` は完全削除（purge）まで行う
- Bicep を直接再実行すると、Web アプリのアプリ設定が Bicep の内容に戻る。中継設定を保つため、再実行は `azure-setup.sh` から行う
