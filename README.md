# 備品予約アプリ

社内の共用備品を予約する Web アプリです。
issue を起点に AI（Claude）が「要件案 → 要件レビュー → 原因分析 → 実装計画 → PR作成 → レビュー・修正」を進め、人は要所の承認だけを行う開発フローで運用しています。

- 仕様（要件）・開発フロー・ラベル・設定の説明：[docs/README.md](./docs/README.md)
- AI への指示：[AGENTS.md](./AGENTS.md)（Claude Code は [CLAUDE.md](./CLAUDE.md) から読み込む）
- 製品の目的：[docs/product.md](./docs/product.md)

## ローカルで動かす

```bash
npm install
npm run dev
```

http://localhost:3000 を開きます。

## テスト

```bash
npm test
```

## 環境の構築と撤去

Azure と GitHub の環境の作り方・止め方・削除のしかたは [infra/README.md](infra/README.md) を参照してください。
