#!/usr/bin/env bash
# 専用 GitHub App をマニフェストから作る（権限を手で選ばずに済む）
#
# 使い方: scripts/github-app-create.sh <Organization 名> <App 名> <秘密鍵の保存先ファイル>
#
# 流れ：
#   1. 作成用の HTML を作ってブラウザで開く →「Create GitHub App」を押す
#   2. 移動先の URL の「?code=」のあとの文字列を、この画面に貼る（1時間・1回だけ有効）
#   3. App が作られ、秘密鍵を指定のファイルに保存する（画面には出さない）
#   4. 表示された Client ID と slug を infra/.env に書く
#
# このあと手作業で行うこと：
#   - App をこのリポジトリだけにインストールする（App の設定 → Install App → Only select repositories）
#   - 秘密鍵を GitHub の Secrets と Key Vault に入れ、ファイルを削除する
set -euo pipefail
source "$(dirname "$0")/lib/common.sh"

ORG="${1:-}"; NAME="${2:-}"; KEY_OUT="${3:-}"
[ -n "$ORG" ] && [ -n "$NAME" ] && [ -n "$KEY_OUT" ] || die "使い方: $0 <Organization 名> <App 名> <秘密鍵の保存先ファイル>"
[ ! -e "$KEY_OUT" ] || die "$KEY_OUT はすでにあります"
case "$KEY_OUT" in "$ROOT"/*) die "秘密鍵はリポジトリの外に保存してください" ;; esac

HTML="$TMP_DIR/create-app.html"
NAME="$NAME" ORG="$ORG" node -e '
  const e = process.env;
  const manifest = {
    name: e.NAME,
    url: `https://github.com/${e.ORG}`,
    redirect_url: `https://github.com/${e.ORG}`,
    public: false,
    hook_attributes: { url: `https://github.com/${e.ORG}`, active: false },
    default_permissions: {
      contents: "write",
      issues: "write",
      pull_requests: "write",
      metadata: "read",
    },
    default_events: [],
  };
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<!DOCTYPE html><meta charset="utf-8"><title>Create GitHub App</title>
<form method="post" action="https://github.com/organizations/${encodeURIComponent(e.ORG)}/settings/apps/new">
<input type="hidden" name="manifest" value="${esc(JSON.stringify(manifest))}">
<p>App 名：${esc(e.NAME)}（権限：contents / issues / pull_requests は write、metadata は read。Webhook なし）</p>
<button type="submit">GitHub で作成画面を開く</button></form>`;
  require("fs").writeFileSync(process.argv[1], html);
' "$HTML"

step "1/3 ブラウザで作成画面を開く"
if command -v cmd.exe >/dev/null 2>&1; then
  cmd.exe /c start "" "$(winpath "$HTML")"
elif command -v open >/dev/null 2>&1; then open "$HTML"
else xdg-open "$HTML"; fi
info "ボタンを押し、GitHub の画面で「Create GitHub App」を押してください"

step "2/3 移動先の URL の「?code=」のあとの文字列を貼ってください"
printf 'code: ' >&2
read -r CODE
CODE="${CODE##*code=}"; CODE="${CODE%%&*}"
[ -n "$CODE" ] || die "code が空です"

step "3/3 App を確定し、秘密鍵を保存"
RESULT="$TMP_DIR/app.json"
gh api -X POST "app-manifests/$CODE/conversions" > "$RESULT"
umask 077
node -e '
  const fs = require("fs");
  const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  fs.writeFileSync(process.argv[2], r.pem, { mode: 0o600 });
  console.error(`   GITHUB_APP_CLIENT_ID=${r.client_id}`);
  console.error(`   GITHUB_APP_SLUG=${r.slug}`);
  console.error(`   App の設定画面：${r.html_url}`);
' "$RESULT" "$(winpath "$KEY_OUT")"
rm -f "$RESULT"
info "秘密鍵を保存しました：$KEY_OUT（中身は表示していません）"
