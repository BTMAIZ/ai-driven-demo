# AGENTS.md

社内の共用備品を予約する Web アプリ（TypeScript / Next.js）。仕様は `docs/` にある。

## 要件（コードより要件が正）

- 仕様の場所：`docs/requirements/REQ-xxx_*.md`（1ファイル＝1機能。最重要は受け入れ条件 AC）、`docs/glossary.md`、`docs/business-rules.md`（BR-xxx）、`docs/constraints.md`、`docs/open-issues.md`（Q-xxx）。製品の目的は `docs/product.md`、決めた理由は `docs/decisions/`
- ステータスが「確定」の要件だけを実装の対象にする
- 書かれていないことは推測で作らない。要件にない変更が必要なら、実装せず要件の追加・変更を提案する
- 未決事項（`docs/open-issues.md` と、本文の `［未決：Q-xxx］`）に関わる部分は実装しない
- 要件の「対象外」は作り込まない
- 用語・命名は `docs/glossary.md` に合わせる（英語名＝コードの名前。「使わない言い方」は使わない）
- テスト名に要件IDと受け入れ条件IDを入れる（例：`REQ-004 AC-7: 同じ接続元の4回目は HTTP 429`）
- 実装やレビューの根拠は ID で示す（例：`REQ-004 AC-8`、`BR-007`）
- 要件を書くときは `docs/requirements/REQ-000_テンプレート.md` に従う。決めきれない点は `docs/open-issues.md` に Q-xxx を足し、本文の該当箇所に `［未決：Q-xxx］` を付ける

## 確認コマンド

- `npm run lint` ／ `npm test` ／ `npm run build`
- 1ファイルだけテスト：`npx vitest run src/lib/reservations.test.ts`

## 注意

- データはサーバーのメモリに保存する。データベースは使わない（`docs/decisions/ADR-002`）
- キー・接続文字列・顧客名・個人情報をコードやドキュメントに書かない（設定は環境変数）

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
