# インプット帳 基本ベース 初期構築 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 収集（RSS→重複除去→Claude要約）→D1→Hono API→Reactダイジェスト画面までを実際に通し、Cloudflareにデプロイ可能な状態にする。

**Architecture:** 1つのWorkerが `web/dist` の静的アセットと `/api/*`（Hono）を配信する。収集バッチ `scripts/collect.ts` はGitHub Actionsで週次実行し、D1へCloudflare REST API経由で書き込む。スキーマは `db/schema.ts`（Drizzle）が唯一の定義元。

**Tech Stack:** TypeScript, React + Vite, Hono, Cloudflare Workers/D1, Drizzle ORM + drizzle-kit, Vitest, wrangler, `@anthropic-ai/sdk`, `fast-xml-parser`, GitHub Actions。npm workspaces は使わず、ルート単一 `package.json` + `web/` のみ別 `package.json`（複雑化を避ける）。

**Spec:** `docs/superpowers/specs/2026-12-15-input-notebook-design.md`

## Global Constraints

- 要約モデル既定は `claude-haiku-5-5`、環境変数 `SUMMARY_MODEL` で変更可。
- チャンネルは `feeds.json` の feed ごとの固定値: `wrestling` / `ai-dev` / `other`。記事内容から判定しない。
- 重複判定は記事URLのSHA-256ハッシュ（`articles.url_hash` UNIQUE）。
- API: `GET /api/digests`、`GET /api/articles?from=&to=&channel=`。書き込みAPIは作らない。
- テーブル: `feeds`, `articles`, `digests`, `memos`, `notes`, `themes`（後ろ3つは定義のみ）。
- 秘密情報（`ANTHROPIC_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`）はリポジトリに置かない。`.env` は `.gitignore`、CIはGitHub Secrets。
- 無料枠の数字はデプロイ前にCloudflare公式で再確認する（Task 6）。
- 「メモを書く」「ネタ帳に追加」ボタンは配置のみ（disabled）。
- **環境**: 現在 Node v18.17.0。Vite/wrangler 4 は Node 20+ が必要なので Task 1 で Node 20 以上へ上げる（`.nvmrc` に `20`）。

## Review Focus

- 空のD1（記事0件）でも `/api/articles` は `[]`、画面は「記事がありません」表示で落ちない（Task 2, 5）。
- `channel` に未知の値や `from > to` を渡しても500にならず400または空配列（Task 2）。
- RSSが壊れている/到達不能な feed があっても、他の feed の処理は続行する（Task 3）。
- 同じ記事を2回収集しても重複行ができない・要約APIを再度呼ばない（Task 3）。
- RSSの日付が欠落/不正な記事は取得時刻で代替し、落とさない（Task 3）。

---

### Task 1: スキャフォールドとDBスキーマ

**Files:**
- Create: `.nvmrc`, `.gitignore`, `package.json`, `tsconfig.json`, `wrangler.toml`, `drizzle.config.ts`, `db/schema.ts`, `db/seed.sql`, `feeds.json`, `.env.example`
- Test: `db/schema.test.ts`

**Interfaces:**
- Produces: `db/schema.ts` が `feeds, articles, digests, memos, notes, themes`（Drizzle sqliteTable）と型 `Article = typeof articles.$inferSelect` を export。`feeds.json` は `{ name: string; url: string; channel: "wrestling"|"ai-dev"|"other" }[]`。
- `articles` 列: `id`(int PK), `urlHash`(text UNIQUE), `url`, `title`, `source`, `channel`, `publishedAt`(ISO文字列), `summary`, `keyPoints`(JSON文字列), `whyImportant`, `createdAt`。`digests` 列: `id`, `weekStart`(YYYY-MM-DD UNIQUE), `overview`, `createdAt`。

- [ ] **Step 1: Node 20+ を使えるようにする** — `nvm install 20 && nvm use`。Run: `node -v` → Expected: `v20` 以上。
- [ ] **Step 2: `git init` 済みの `master` を `main` に改名**（`git branch -M main`）し、`.gitignore`（`node_modules`, `.env`, `.dev.vars`, `.wrangler`, `web/dist`）を作る。
- [ ] **Step 3: 依存を導入** — root: `hono drizzle-orm @anthropic-ai/sdk fast-xml-parser`、dev: `typescript wrangler drizzle-kit vitest tsx @cloudflare/workers-types better-sqlite3 @types/better-sqlite3`。
- [ ] **Step 4: Write the failing test** `db/schema.test.ts`: better-sqlite3 のメモリDBに生成マイグレーションを適用し、(a) 同一 `urlHash` の2件目INSERTが UNIQUE 制約で例外、(b) 6テーブルすべてが存在する、を assert。
- [ ] **Step 5: Run** `npx vitest run db/schema.test.ts` → Expected: FAIL（schema未定義）。
- [ ] **Step 6: `db/schema.ts` を実装**（上記列定義）、`drizzle.config.ts`（dialect sqlite, out `db/migrations`）、`npx drizzle-kit generate` でマイグレーション生成。`wrangler.toml` に `[assets] directory="web/dist"`, `[[d1_databases]] binding="DB"`, `main="worker/index.ts"` を設定。`feeds.json` に3チャンネル各1件程度のサンプルRSS（実在するURLを確認して入れる）。
- [ ] **Step 7: Run** `npx vitest run db/schema.test.ts` → Expected: PASS。
- [ ] **Step 8: Commit** — `git add -A && git commit -m "scaffold project and define D1 schema"`

### Task 2: Hono API（読み取り専用）

**Files:**
- Create: `worker/index.ts`, `worker/routes.ts`
- Test: `worker/routes.test.ts`

**Interfaces:**
- Consumes: `db/schema.ts` の `articles`, `digests`。
- Produces: `createApp(db: DrizzleD1Database | BetterSQLite3Database): Hono`（テストではbetter-sqlite3を渡せるようにDBは注入）。`worker/index.ts` は `export default { fetch }` で `/api/*` をHono、他は `env.ASSETS` へ。
- レスポンス: `GET /api/articles` → `Article[]`（`keyPoints` はパース済み `string[]`、`publishedAt` 降順）。`GET /api/digests` → `{ weekStart: string; overview: string }[]`（`weekStart` 降順）。

- [ ] **Step 1: Write failing tests** `worker/routes.test.ts`（メモリDBに3記事投入）: `from/to` で範囲絞り込み、`channel=wrestling` で絞り込み、空DBで `[]`、`channel=bogus` → 400、`from>to` → 400、`/api/digests` が降順。
- [ ] **Step 2: Run** `npx vitest run worker/routes.test.ts` → Expected: FAIL。
- [ ] **Step 3: Implement `createApp` in `worker/routes.ts`**（クエリ検証は手書きで十分、zodは入れない）。
- [ ] **Step 4: `worker/index.ts` を実装**（D1バインディングから `drizzle(env.DB)` を作り `createApp`）。
- [ ] **Step 5: Run** 同テスト → Expected: PASS。
- [ ] **Step 6: Commit** — `git commit -am "add read-only articles/digests API"`

### Task 3: 収集バッチ

**Files:**
- Create: `scripts/rss.ts`, `scripts/summarize.ts`, `scripts/d1.ts`, `scripts/collect.ts`
- Test: `scripts/rss.test.ts`, `scripts/collect.test.ts`

**Interfaces:**
- `parseFeed(xml: string, fetchedAt: Date): { url: string; title: string; publishedAt: string }[]`（RSS2.0とAtom両対応、日付欠落/不正は `fetchedAt`）。
- `urlHash(url: string): string`（SHA-256 hex）。
- `summarize(client: Pick<Anthropic,"messages">, model: string, a: {title:string;url:string}): Promise<{ summary: string; keyPoints: string[]; whyImportant: string }>`（JSON出力を要求しパース）。`weeklyOverview(client, model, titles: string[]): Promise<string>`。
- `interface Store { existingHashes(hashes: string[]): Promise<Set<string>>; insertArticle(row): Promise<void>; upsertDigest(weekStart: string, overview: string): Promise<void> }`、`d1.ts` は REST（`/accounts/{id}/d1/database/{db}/query`）実装 `createD1Store(env)`。
- `runCollect(deps: { feeds; fetchText: (url)=>Promise<string>; client; model; store; now: Date }): Promise<{ added: number; skipped: number; failedFeeds: string[] }>`。

- [ ] **Step 1: Write failing tests** `scripts/rss.test.ts`: RSS2.0/Atom各フィクスチャのパース、`pubDate` 不正で `fetchedAt` 代替、`urlHash` が同一URLで同値。
- [ ] **Step 2: Write failing tests** `scripts/collect.test.ts`（fake `fetchText`/`client`/`Store`）: 1つのfeedが例外を投げても `failedFeeds` に入り他feedは処理される、既存ハッシュの記事は `summarize` が呼ばれず `skipped` に数えられる、2回続けて実行しても `insertArticle` は初回分のみ。
- [ ] **Step 3: Run** `npx vitest run scripts` → Expected: FAIL。
- [ ] **Step 4: Implement** `rss.ts`（`fast-xml-parser`）、`summarize.ts`（プロンプトは日本語で要約・要点3つ以内・なぜ重要かを指示、`SUMMARY_MODEL ?? "claude-haiku-5-5"`）、`d1.ts`、`runCollect`、`collect.ts`（環境変数を読んで `runCollect` を呼ぶエントリ。`weekStart` は実行日を含む週の月曜）。
- [ ] **Step 5: Run** `npx vitest run scripts` → Expected: PASS。
- [ ] **Step 6: 実地確認（キー必須）** `.env` に値を置き `npx tsx scripts/collect.ts` → Expected: `added: N` が出力され、`npx wrangler d1 execute <db> --remote --command "select count(*) from articles"` が N 以上。キー未設定なら「未実施」と報告して先へ進む。
- [ ] **Step 7: Commit** — `git commit -am "add RSS collection and summarization batch"`

### Task 4: ダイジェスト画面（React）

**Files:**
- Create: `web/`（Vite react-ts）、`web/src/api.ts`, `web/src/App.tsx`, `web/src/components/ArticleCard.tsx`, `web/src/range.ts`
- Test: `web/src/range.test.ts`, `web/src/App.test.tsx`

**Interfaces:**
- Consumes: Task 2 のAPIレスポンス型。
- Produces: `range(preset: "thisWeek"|"lastWeek"|"thisMonth", now: Date): { from: string; to: string }`（週は月曜始まり、YYYY-MM-DD）。`fetchArticles(q)`, `fetchDigests()`。

- [ ] **Step 1: Write failing tests**: `range.test.ts`（週境界・月初）、`App.test.tsx`（`fetch` をモックし、記事カードにチャンネル・配信元・日付・タイトル・要点・なぜ重要か・元記事リンクが出る、0件で「記事がありません」、チャンネル切替でクエリに `channel=` が付く、「メモを書く」「ネタ帳に追加」が disabled）。devに `vitest jsdom @testing-library/react`。
- [ ] **Step 2: Run** `cd web && npx vitest run` → Expected: FAIL。
- [ ] **Step 3: Implement** 上記。見た目はモックに沿う（週の総括＋カード一覧、期間・チャンネルのフィルタ）。`vite.config.ts` に `/api` のdev proxy（`http://localhost:8787`）。
- [ ] **Step 4: Run** 同テスト → Expected: PASS。`npm run build` が成功し `web/dist` ができる。
- [ ] **Step 5: Commit** — `git commit -am "add digest UI"`

### Task 5: ローカル統合確認

**Files:**
- Modify: `package.json`（scripts: `dev`, `db:migrate:local`, `db:seed:local`, `test`）
- Create: `db/seed.sql`（サンプル記事数件）

- [ ] **Step 1:** `npx wrangler d1 migrations apply <db> --local` → `db:seed:local` でサンプル投入。
- [ ] **Step 2:** `wrangler dev`（8787）と `web` の `vite`（5173）を起動し、`curl localhost:8787/api/articles` が JSON 配列を返すことを確認。
- [ ] **Step 3:** ブラウザで画面にサンプル記事が表示され、チャンネル/期間フィルタが効くことを確認（スクリーンショットか目視記録を残す）。
- [ ] **Step 4:** `npm test`（root + web）が全てPASS。
- [ ] **Step 5: Commit** — `git commit -am "wire local dev workflow and seed data"`

### Task 6: デプロイ設定と週次ワークフロー

**Files:**
- Create: `.github/workflows/collect.yml`, `README.md`

- [ ] **Step 1:** `collect.yml`: `on: schedule`（週1、cron は UTC で指定）と `workflow_dispatch`、`actions/setup-node@v4`（node 20）、`npm ci`、`npx tsx scripts/collect.ts`、secrets 4種を env に渡す。
- [ ] **Step 2:** Cloudflare公式で無料枠（Workers/D1）の数字を再確認し、README に確認日つきで記載。
- [ ] **Step 3:** README に、D1作成・`database_id` 設定・マイグレーション適用・secrets登録・`wrangler deploy` の手順を書く。
- [ ] **Step 4: 検証** `npx wrangler deploy --dry-run` → Expected: エラーなし。実デプロイ・Actions手動実行はユーザーのCloudflare/GitHub認証が必要なため、手順提示までとする。
- [ ] **Step 5: Commit** — `git add -A && git commit -m "add weekly workflow and deploy docs"`

---

## Self-Review メモ

- 設計書8章の完了基準4項目: ローカル表示(Task 4,5)、collect通し(Task 3)、deploy(Task 6 dry-run)、Actions定義(Task 6)。
- 実デプロイ・実キーでの収集はユーザーの認証情報が必要なため、計画上は「確認できなかった場合は未実施と明記」とする。
