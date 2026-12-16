# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

基本ベースを実装済み。ローカルのテストと `wrangler dev` での動作は確認済み。**本番 Cloudflare へは手動デプロイ済み**（https://input-notebook.stack-daily-news.workers.dev）。**実キーでの収集（`npm run collect`）と GitHub Actions の実行は未確認**（認証情報が必要）。

- 設計書: `docs/specs/2026-12-15-input-notebook-design.md`
- 実装計画: `docs/plans/2026-12-15-initial-build.md`
- 経緯: `docs/2026-12-15-session-summary.md`
- 手順: `README.md`

ドキュメントは日本語。設計書は `docs/specs/`、実装計画は `docs/plans/` に置く（skills の既定の `docs/superpowers/` は使わない）。設計書・計画とコードが食い違ったら、勝手に直さずユーザーに確認する。

## Architecture（計画上の構成）

1つのCloudflare Workerが、静的アセット（`web/dist`）と Hono の `/api/*` を配信する。収集バッチは Worker とは別系統で、GitHub Actions が週次実行する。

本番デプロイは `npm run deploy`（ローカル）または Actions の `deploy`（手動実行。main への push トリガーは未導入、Issue #3）。

- `web/` React + Vite（TS）。ダイジェスト画面のみ。メモ・ネタ帳ボタンは配置だけ（disabled）。
- `worker/` Hono API（読み取り専用）。`createApp(db)` はDBを注入する形にして、テストでは better-sqlite3 を渡す。
- `db/schema.ts` Drizzle のスキーマが唯一の定義元。マイグレーションは `db/migrations`。
- `scripts/collect.ts` `feeds.json` を読む（週の総括は、その週に公開された保存済み記事すべてから作り直す。週は月曜始まり・UTC） → RSS取得 → URLのSHA-256で重複除去 → Claude APIで要約 → D1へ保存。D1書き込みは Cloudflare REST API 経由（Actionsのシークレットで認証）。
- `feeds.json` 購読RSS。チャンネル（`wrestling` / `ai-dev` / `other`）はフィードごとの固定値で、記事内容からは判定しない。

## 開発体制

役割は `.claude/agents/` の5つ（詳細は各ファイル。ここには複写しない）。サブエージェント同士は直接呼ばず、メインセッションが成果物を受け渡す。

| 役割 | 用途 |
|---|---|
| `architect` | 設計方針・影響範囲・タスク分解・Issue 分割判断（読み取り専用） |
| `designer` | `web/` の画面・操作・アクセシビリティの設計と実装（編集は `web/` 配下のみ） |
| `programmer` | 合意済みタスク1つを TDD で実装（コード・テスト・関連文書を編集） |
| `qa` | 受け入れ条件の検証とテスト観点の洗い出し（テスト実行のみ、ソースは編集しない） |
| `reviewer` | 差分を受け入れ条件と規約に照らしてレビュー（読み取り専用） |

- reviewer / qa / designer の Bash 制限は今のところ文章での指示のみ。Hook による技術的な強制は将来 Issue 化する。
- 起点は `ticket-flow` skill（Issue 作成は `write-issue`、PR 作成は `open-pr`）。
- Issue には要求・受け入れ条件・設計方針・タスクを書く。ユーザーがタスクを承認するまで実装に着手しない。
- 1 Issue に複数 PR 可。途中の PR は `Refs #N`、最後の PR のみ `Closes #N`。
- 大きい Issue は分割する。目安は受け入れ条件が5項目超、または独立した価値が混在。最終判断はユーザー。
- 完了の定義: 受け入れ条件がすべて確認済み / `npm test`（root + web）が通る / レビュー指摘が解消済み（必須はすべて解消、推奨・nit は対応または見送り理由を明記） / 影響する文書を更新済み。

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
npm run deploy                             # 本番デプロイ（test → web build → 本番D1マイグレーション → wrangler deploy）
npm run db:migrate:remote                  # 本番D1へマイグレーション適用のみ
```
