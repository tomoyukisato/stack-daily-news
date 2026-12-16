# インプット帳（仮称）

プロレスと技術ニュースのRSSを週1回集めて、Claude APIで要約し、ダイジェストとして読むための個人用アプリ。
フロント・API・DBはすべてCloudflare（1つのWorkerが静的アセットと `/api/*` を配信）、収集バッチはGitHub Actionsで週次実行する。

設計: [docs/specs/2026-12-15-input-notebook-design.md](docs/specs/2026-12-15-input-notebook-design.md)

## ローカル開発

Node 24（`.node-version`）。

```bash
npm ci && npm --prefix web ci
npm test                      # 全テスト（root + web）
npm run db:migrate:local      # ローカルD1にマイグレーション適用
npm run db:seed:local         # サンプル記事を投入
npm --prefix web run build    # web/dist を作る
npm run dev                   # http://localhost:8787 （画面とAPI）
npm --prefix web run dev      # 画面だけ HMR で開発（:5173、/api は :8787 へproxy）
```

## 収集バッチ

`feeds.json` のRSS（各フィード最新10件まで）を取得 → 記事URLのハッシュで重複除去 → Claude APIで要約 → D1へ保存。
要約モデルは既定 `claude-haiku-5-5`、環境変数 `SUMMARY_MODEL` で変更できる。

```bash
cp .env.example .env   # 4つの値を入れる
set -a && . ./.env && set +a && npm run collect
```

## デプロイ（初回）

1. `npx wrangler login`
2. `npx wrangler d1 create input-notebook` → 出力された `database_id` を [wrangler.toml](wrangler.toml) に書く（現在はローカル用のダミー値）
3. `npx wrangler d1 migrations apply input-notebook --remote`
4. `npm --prefix web run build && npx wrangler deploy`
5. GitHub の Settings → Secrets に `ANTHROPIC_API_KEY` / `CLOUDFLARE_API_TOKEN`（D1編集権限）/ `CLOUDFLARE_ACCOUNT_ID` / `D1_DATABASE_ID` を登録
6. Actions の `collect` を手動実行（workflow_dispatch）して動作確認

## 無料枠（Cloudflare公式で確認、2026-12-16）

- Workers Free: 動的リクエスト 1日10万件。静的アセットへのリクエストは無料・無制限。
- D1 Free: 読み取り 1日500万行、書き込み 1日10万行、保存 合計5GB。
- 費用が出るのはClaude APIの要約のみ。

## 公開方針

閲覧は公開。書き込み系（将来のメモ・ネタ帳）は本人のみに制限する。方式（Cloudflare Access か簡易トークン）は書き込み機能を作る時に決める。

## GitHub 連携の準備

Issue / PR を使う開発フロー（[CLAUDE.md](CLAUDE.md) の「開発体制」）のための準備。`gh` が使えるようになるまでは、`write-issue` / `open-pr` は Markdown を出力するので、GitHub に貼って使う。Issue は必須欄を持つフォーム（空の Issue は作れない）なので、`write-issue` は欄ごとに1ブロックを出力する。各ブロックを対応する欄に貼る。

1. remote を確認し、ブランチを push する
   - `git remote -v` で確認する。未設定なら `git remote add origin <URL>` を実行する
   - `git push -u origin <ブランチ名>`（remote の有無にかかわらず、push するときに実行する）
2. `gh`（GitHub CLI）を導入し、`gh auth login` でログインする
3. ラベルを作る（既存でも失敗しないよう `--force`。`bug` は新規リポジトリに既定である）
   ```bash
   gh label create feature --force
   gh label create bug --force
   ```
