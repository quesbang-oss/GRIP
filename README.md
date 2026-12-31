# GRIP: THE HUNT

2D物理アーム移動サバイバルホラーゲーム（PC / スマホ・オンラインP2P対戦対応）。

## 公開・起動方法

このゲームは `items/*.json` を `fetch()` で読み込むため、`file://` 直開きではなく HTTP / HTTPS 環境（GitHub Pages やローカルサーバー）で開く必要があります。

### GitHub Pages で遊ぶ場合
1. リポジトリの `Settings` → `Pages` を開く
2. `Source` を `Deploy from a branch`、Branch を `main` / `/ (root)` に設定して保存
3. 発行された `https://<ユーザー名>.github.io/<リポジトリ名>/` にアクセス

### ローカルPCでテストする場合
```bash
python3 -m http.server 8000
