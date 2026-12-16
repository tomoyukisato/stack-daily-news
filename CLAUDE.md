# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

基本ベースを実装済み（ブランチ `initial-build`）。ローカルのテストと `wrangler dev` での動作は確認済み。**実キーでの収集（`npm run collect`）、実デプロイ、GitHub Actions の実行は未確認**（認証情報が必要）。

- 設計書: `docs/specs/2026-12-15-input-notebook-design.md`
- 実装計画: `docs/plans/2026-12-15-initial-build.md`
- 経緯: `docs/2026-12-15-session-summary.md`
- 手順: `README.md`

ドキュメントは日本語。設計書は `docs/specs/`、実装計画は `docs/plans/` に置く（skills の既定の `docs/superpowers/` は使わない）。設計書・計画とコードが食い違ったら、勝手に直さずユーザーに確認する。

## Architecture（計画上の構成）

1つのCloudflare Workerが、静的アセット（`web/dist`）と Hono の `/api/*` を配信する。収集バッチは Worker とは別系統で、GitHub Actions が週次実行する。

- `web/` React + Vite（TS）。ダイジェスト画面のみ。メモ・ネタ帳ボタンは配置だけ（disabled）。
- `worker/` Hono API（読み取り専用）。`createApp(db)` はDBを注入する形にして、テストでは better-sqlite3 を渡す。
- `db/schema.ts` Drizzle のスキーマが唯一の定義元。マイグレーションは `db/migrations`。
- `scripts/collect.ts` `feeds.json` を読む（週の総括は、その週に公開された保存済み記事すべてから作り直す。週は月曜始まり・UTC） → RSS取得 → URLのSHA-256で重複除去 → Claude APIで要約 → D1へ保存。D1書き込みは Cloudflare REST API 経由（Actionsのシークレットで認証）。
- `feeds.json` 購読RSS。チャンネル（`wrestling` / `ai-dev` / `other`）はフィードごとの固定値で、記事内容からは判定しない。

## 守るべき決まり

- 書き込みAPIは今回作らない。将来の書き込み系は本人のみに制限する（Cloudflare Access か簡易トークン。方式はその時に決める）。
- 要約モデル既定は `claude-haiku-5-5`。環境変数 `SUMMARY_MODEL` で変更できるようにする。
- 秘密情報（`ANTHROPIC_API_KEY`、`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`D1_DATABASE_ID`）は `.env` / `.dev.vars` に置き、gitに入れない。
- Cloudflare無料枠の数字は設計書では記憶ベース。デプロイ前に公式で再確認する。
- Node 24 を使う（`.node-version` / `.nvmrc`）。この環境の既定は v18.17.0 なので、nodenv が `.node-version` を読めば自動で切り替わる。

## Commands

```bash
npm test                                   # root: db / worker / scripts のテスト（Vitest）
npx vitest run worker/routes.test.ts       # 単一ファイル
npx vitest run -t "テスト名"                # 単一テスト
(cd web && npx vitest run)                 # フロントのテスト
npx drizzle-kit generate                   # スキーマ変更からマイグレーション生成
npx wrangler d1 migrations apply <db> --local
npx wrangler dev                           # Worker + API（:8787）。web は cd web && npx vite（:5173、/api を :8787 へproxy）
npx tsx scripts/collect.ts                 # 収集バッチを手元実行（.env 必須）
npx wrangler deploy --dry-run
```
