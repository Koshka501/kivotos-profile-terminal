# キヴォトス広域合同演習 行動プロファイル適性照合端末（MVP）

連邦生徒会（防衛室・行政委員会）× ミレニアムサイエンススクール共同開発という設定の、『ブルーアーカイブ』非公式・行動プロファイル＆生徒相性診断静的Webアプリです。

## 主な特徴
- **完全静的・ローカル完結**: 108問の回答・24尺度算出・マッチング・識別コード照合はすべてブラウザ内のみで完結し、外部へ送信しません（途中保存は `localStorage` のみ）。
- **外部画像ゼロ**: CSS の幾何学装飾（`skewX(-12deg)` / `clip-path` / ドット方眼 / ハザードストライプ）とインライン SVG のみで世界観 UI を構築しています。
- **TSV 自動変換**: `data-source/ブルアカ設問選定_108問_学園生活訳.tsv` から固定シードのインターリーブ配置（12問×9ページ、各ページ重複尺度ゼロ・極性バランス均等）で `src/data/questions.json` を生成します。
- **生徒データ拡張容易**: `src/data/students.json` に同一スキーマでオブジェクトを追加するだけで、類似2名・短所補完1名・接近注意1名のマッチング候補へ即座に反映されます。

## ローカル起動手順

```bash
# 1. 依存パッケージをインストール
npm install

# 2. TSV から 108問 JSON を再生成（すでに生成済みですが更新時に実行）
npm run gen:questions

# 3. ロジック・不変条件（SPECIAL=BACK / コード往復 / 設問構造）を検証
npm run test:logic

# 4. 開発サーバー起動（http://localhost:4321）
npm run dev
```

トップ画面の **「デモ回答で結果UIを確認（MVP検証用）」** ボタンを使うと、108問を手動入力せずに結果画面・重ね六角チャート・識別コード・SNS出力・小隊照合まで一気通貫で動作確認できます。

## Cloudflare へのデプロイ手順

### 方法 A：Cloudflare Workers（Static Assets / 推奨）
同梱の `wrangler.jsonc` をそのまま利用できます。

```bash
# 初回のみ Cloudflare ログイン
npx wrangler login

# ビルド＆デプロイ
npm run deploy
```

GitHub 連携を使う場合は、Cloudflare ダッシュボードの **Workers & Pages → Create → Workers → Connect to Git** でリポジトリを選択し、以下を設定します。
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`

### 方法 B：Cloudflare Pages
Cloudflare ダッシュボードの **Workers & Pages → Pages → Connect to Git** でリポジトリを選択し、以下を設定します。
- **Framework preset**: `Astro`
- **Build command**: `npm run build`
- **Build output directory**: `dist`

## 公開前の差し替えポイント
- `src/pages/contact.astro` 内の外部匿名窓口 URL（`https://marshmallow-qa.com/your_account_placeholder`）を実URLへ変更してください。
- `src/data/students.json` のダミー生徒8名を、本番用の全生徒データへ差し替え・追記してください。
