# 備品予約アプリ

社内の共用備品を予約する Web アプリです。
issue を起点に AI（Claude）が「原因分析 → 実装計画 → PR作成 → レビュー・修正」を進め、人は要所の承認だけを行う開発フローで運用しています。

詳しい構成と運用は [CLAUDE.md](./CLAUDE.md) を参照してください。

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
