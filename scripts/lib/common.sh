# scripts/ のスクリプトが共通で使う関数（source して使う）
#
# - 設定は infra/.env（infra/env.example をコピーして作る。コミットしない）から読む
#   別の設定ファイルを使うときは ENV_FILE=path を指定する
# - Windows（Git Bash）でも動くように、az に渡すパスは Windows 形式に直す
# - キーや接続文字列は画面にもファイルにも出さない（一時ファイルは終了時に消す）

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/infra/.env}"
OUT_FILE="${OUT_FILE:-${ENV_FILE}.out}"

# Git Bash がリソース ID（/subscriptions/...）をパスとして書き換えないようにする
export MSYS_NO_PATHCONV=1

step() { printf '\n== %s\n' "$*" >&2; }
info() { printf '   %s\n' "$*" >&2; }
die() { printf 'エラー: %s\n' "$*" >&2; exit 1; }

load_env() {
  [ -f "$ENV_FILE" ] || die "$ENV_FILE がありません（infra/env.example をコピーして作ってください）"
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  [ -f "$OUT_FILE" ] && . "$OUT_FILE"
  set +a
  BASE_NAME="${BASE_NAME:-equipment-reservation}"
  DEPLOY_APP_NAME="${DEPLOY_APP_NAME:-gh-deploy-$BASE_NAME}"
  READER_APP_NAME="${READER_APP_NAME:-gh-alert-reader-$BASE_NAME}"
}

need() {
  local v
  for v in "$@"; do
    [ -n "${!v:-}" ] || die "$v が設定されていません（$ENV_FILE）"
  done
}

# az に渡すファイルパス（Windows では C:\... の形にする）
winpath() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi
}

# 一時ディレクトリ（終了時に消す）
TMP_DIR="$(mktemp -d)"
# node など Windows のプログラムにも渡すため、C:/... の形にする（MSYS_NO_PATHCONV=1 では自動で変換されない）
command -v cygpath >/dev/null 2>&1 && TMP_DIR="$(cygpath -m "$TMP_DIR")"
trap 'rm -rf "$TMP_DIR"' EXIT

# JSON ファイルから値を取り出す（jq がない環境でも動くように node を使う）
# 使い方: json_get file 'outputs.webAppName.value'
json_get() {
  node -e '
    const o = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const v = process.argv[2].split(".").reduce((a, k) => (a == null ? a : a[k]), o);
    process.stdout.write(v == null ? "" : String(v));
  ' "$1" "$2"
}

# 「名前=値」の形で、値をファイルに書く（値は画面に出さない）
# 使い方: write_kv file NAME VALUE
write_kv() {
  local file="$1" name="$2" value="$3"
  touch "$file"
  grep -v "^${name}=" "$file" > "$file.tmp" || true
  printf '%s=%s\n' "$name" "$value" >> "$file.tmp"
  mv "$file.tmp" "$file"
}

# GitHub Actions の OIDC トークンの subject（main ブランチ）
# このリポジトリでは「owner@ID/repo@ID」の形になる（名前だけの形だと AADSTS700213 で失敗する）
# 違う形のときは OIDC_SUBJECT で上書きする
oidc_subject() {
  gh api "repos/$1" --jq '"repo:\(.owner.login)@\(.owner.id)/\(.name)@\(.id):ref:refs/heads/main"'
}
