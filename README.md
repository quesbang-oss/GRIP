# GRIP: THE HUNT

2D物理アーム移動サバイバルホラーゲーム（PC / スマホ・オンラインP2P対戦対応）。

## 公開・起動方法

このゲームは `data/*.json` と `items/*.json` を `fetch()` で読み込むため、`file://` 直開きではなく HTTP / HTTPS 環境（GitHub Pages やローカルサーバー）で開く必要があります。

### GitHub Pages で遊ぶ場合
1. リポジトリの `Settings` → `Pages` を開く
2. `Source` を `Deploy from a branch`、Branch を `main` / `/ (root)` に設定して保存
3. 発行された `https://<ユーザー名>.github.io/<リポジトリ名>/` にアクセス

### ローカルPCでテストする場合
```bash
python3 -m http.server 8000
```

起動したら `http://localhost:8000/` を開きます。GitHub Pages では `css` `data` `items` `js` フォルダも必ずアップロードしてください。

> オンライン対戦は、全員が同じ最新版を読み込んでいる必要があります（旧版は新しい敵とステージを扱えません）。更新後はページを再読み込みしてください。

## フォルダ構成

| 場所 | 内容 |
| --- | --- |
| `index.html` | 画面の構造 |
| `css/style.css` | 見た目 |
| `js/boot.js` | データを読み込んで確認し、ゲームを起動する |
| `js/main.js` | ゲーム本体 |
| `js/enemySystem.js` | 敵の特殊AI・能力・見た目の描画 |
| `js/stageSystem.js` | ステージデータの管理 |
| `js/community.js` `js/presence.js` `js/i18n.js` | スタンプ・フレンド / オンライン人数 / 英語表示 |
| `data/enemies.json` | 敵の一覧と数値 |
| `data/stages.json` | ステージの一覧と地形 |
| `items/*.json` | ショップ・メダル・報酬 |

## 敵を追加する

1. `data/enemies.json` の `enemies` 配列の **末尾** に項目を足します（並び順が番号になるので、途中への挿入や並び替えはしないでください）。
2. 既存の敵の項目をコピーし、`id` を重複しない値にして、名前や数値を変えます。
   - `behavior`: 能力の種類。`tackle` `stein` `spidey` `polly` `shout` `blink` `tracker` `trapMaster` `speedDemon` `titan` `thinking` `numimesunoru` `tori`
   - `appearance.design`: 見た目。上と同じ名前が使えます
3. 既存の `behavior` と `design` を使うだけなら、プログラムの変更は不要です。新しい能力や見た目は `js/enemySystem.js` の `behaviors` / `designs` に追加し、その名前を JSON に書きます。
4. 英語表示用の文章は、項目内の `en` に書けます。

## ステージを追加する

`data/stages.json` の `stages` 配列の末尾に項目を足し、`enemy` に敵の `id` を指定します。初回クリア報酬を付ける場合は `items/medals.json` と `items/stage_rewards.json` にも追加します。

JSONの書き方に誤りがあると、起動時にファイル名と理由が画面に表示されます。

## ビジュアル改修（V.Visual_Horror）

見た目・演出・アニメーションだけの更新です。移動、当たり判定、敵AI、能力、ステージ、ルール、オンライン処理は変えていません。

- `js/visualFx.js`（新規）: 体の傾き・伸縮・振り向き、敵13体の追加パーツと質感、輪郭の発光、残像、能力発動・命中・捕獲の演出
- 画質「低」（または自動で軽量化された時）は、輪郭発光・残像・質感を省きます
