# AI駆動開発デモ（備品予約アプリ）

GitHub issue を起点に、AI（Claude）が「原因分析 → 実装計画 → PR作成 → レビュー・修正」までを進め、
人は要所の承認だけを行う「AI駆動開発」のデモです。

詳しい設計・方針は [CLAUDE.md](./CLAUDE.md) を参照してください。

## ローカルで動かす

```bash
npm install
npm run dev
```

http://localhost:3000 を開きます。

## テスト

テストには vitest を使っています。

- lint：`npm run lint`
- ビルド：`npm run build`

```bash
npm test
```
