# S.C.H.A.L.E. サイト更新ガイド（Cloudflare Pages ＋ GitHub）

公開URL（本番）: `https://schale-emulator.pages.dev`

---

## 1. 通常の更新手順（UI・文言・生徒データ・設問の変更後）

プロジェクトフォルダ内で以下を順番に実行します。

```bash
# 1. ローカルで表示・動作を確認（任意・http://localhost:4321）
npm run dev

# 2. ロジックとデータの整合性を検証
npm run test:logic
node scripts/simulate-matching.mjs

# 3. 本番ビルド（questions.json 再生成 ＋ dist/ 出力）
npm run build

# 4. Cloudflare Pages（本番）へデプロイ
npx wrangler pages deploy dist --project-name=schale-emulator
```

デプロイ完了後、数十秒〜1分ほどで本番URL `https://schale-emulator.pages.dev` に反映されます（反映が見えない場合は `Ctrl + Shift + R` でスーパーリロードしてください）。

---

## 2. GitHub への変更保存（バックアップ・履歴管理）

デプロイとあわせて GitHub 側も最新化しておきます。**`git commit` には必ず `-m "メッセージ"` を付けてください。**

```bash
git add .
git commit -m "変更内容のメモ（例: Update intro text / Add students）"
git push
```

---

## 3. よくある更新箇所の早見表

| 更新したい内容 | 対象ファイル | 備考 |
| :--- | :--- | :--- |
| トップ画面の内容紹介・文言 | `src/pages/index.astro` | そのまま編集してビルド |
| 生徒データの追加・数値調整 | `src/data/students.json` | Zスコア平均・SDは自動再計算されるためロジック修正不要 |
| 設問文（全108問）の修正 | `data-source/ブルアカ設問選定_108問_学園生活訳.tsv` | `npm run build` 実行時に `src/data/questions.json` へ自動変換 |
| Twitter（X）投稿文面・ハッシュタグ | `src/lib/snsShare.ts` | 100字以内制約・`#SCHALE診断` 付き |
| 問い合わせ窓口URL | `src/pages/contact.astro` | 外部匿名窓口のURLを差し替え |
| 見た目（色・枠線・フォント） | `src/styles/global.css` / `src/layouts/BaseLayout.astro` | 純黒 `#000000`・外部画像不使用を維持 |
| 被検者スコアの微調整オフセット | `src/lib/matching.ts` | `MATCHING_SCALE_OFFSETS` を調整 |

---

## 4. 生徒データ追加時のチェックポイント
- `squadClass` が `"SPECIAL"` の生徒は、`position` を必ず `"BACK"` にしてください。
- 武器種は `AR / SR / HG / SMG / MG / SG / RL / GL / MT / FT / RG` に対応しています。
- 追記後は `npm run test:logic` と `node scripts/simulate-matching.mjs` を実行し、エラーや極端な偏りがないか確認してからデプロイすると安全です。

---

## 5. トラブル時の対処法

- **`git commit` で `-m` を付け忘れて黒いエディタ（Vim）が開いた場合**:
  - そのまま完了する：`i` → メッセージ入力 → `Esc` → `:wq` → `Enter` → `git push`
  - いったん閉じてやり直す：`Esc` → `:q!` → `Enter` → 改めて `git commit -m "メッセージ"` → `git push`
- **デプロイ直後に「安全ではありません」と出て開けない場合**:
  - 新規作成直後はSSL証明書の発行に1〜5分かかります。2〜3分待ってから、先頭ハッシュのない本番URL `https://schale-emulator.pages.dev` をシークレットウィンドウまたは `Ctrl + Shift + R` で開いてください。
- **ログイン切れでデプロイに失敗した場合**:
  - `npx wrangler login` を実行して再認証してから `npx wrangler pages deploy dist --project-name=schale-emulator` を再実行します。
- **ビルドエラーが出た場合**:
  - 直前に編集した JSON（カンマの抜け・余分な末尾カンマ）や TypeScript の型エラーを確認してください。
