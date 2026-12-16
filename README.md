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

## デプロイ

本番: https://input-notebook.stack-daily-news.workers.dev

### 初回セットアップ（実施済み）

本番の D1 作成と [wrangler.toml](wrangler.toml) への `database_id` 設定は実施済み。新しい環境で作り直す場合のみ、次を行う。

1. `npx wrangler login`
2. `npx wrangler d1 create input-notebook` → 出力された `database_id` を [wrangler.toml](wrangler.toml) に書く
3. 続けて `npm run deploy`（次節）

### 通常のデプロイ（ローカル）

```bash
npm run deploy
```

テスト → web ビルド → 本番D1へマイグレーション適用 → `wrangler deploy` を順に実行する。

- 前提: `npm ci && npm --prefix web ci` 済み、`npx wrangler login` 済み。
- main が最新で、未コミットの変更がない状態で実行する。
- 確認プロンプトが出るのは、未適用のマイグレーションがあるときの `d1 migrations apply --remote` のみ。`wrangler deploy` は確認なしで進む。CI（非対話）ではマイグレーションも確認なしで進む。
- マイグレーションだけ適用する場合は `npm run db:migrate:remote`。

### CI のデプロイ（`deploy` ワークフロー）

Actions の `deploy` を手動実行（workflow_dispatch）する。ジョブは main 上でのみ実行される（`if` に加えて environment のブランチ制限を併用する。下記 Secrets 参照）。手動実行できるのはリポジトリへの書き込み権限者のみ。`environment: production` の Secret を使う。main への push トリガーは未導入（Issue #3 で対応予定）。将来、environment に必須レビュアーを足せば承認ゲートにできる。

### Secrets

| 名前 | 用途 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | デプロイ用: Workers の編集（Workers Scripts Edit）と D1 の編集（D1 Edit）権限 |
| `CLOUDFLARE_ACCOUNT_ID` | アカウントID |

権限名は Cloudflare 公式（API トークンの権限一覧）で確認済み（2026-12-16）だが、`wrangler deploy` が追加で要求する権限（例: Workers の静的アセット配信に関わるもの）の有無は公式で要確認。実行して権限不足のエラーが出たら追加する。

`deploy` 用には別のトークンを作り、GitHub の Settings → Environments → `production` → Secrets に上の2つを登録する。`collect` 用の最小権限トークン（リポジトリ Secrets）は変えない。

- Settings → Environments → `production` → Deployment branches and tags を「Selected branches」の `main` のみにする。ワークフローの `if: github.ref == 'refs/heads/main'` は多層防御として残す（`if` だけでは、書き込み権限者が別ブランチでワークフローを書き換えて Secret を読めてしまう）。
- environment と Secret を登録する前に `deploy` を実行しない。未登録だと同名のリポジトリ Secret（`collect` 用の D1 権限だけのトークン）が使われ、マイグレーションだけ成功して `wrangler deploy` が権限不足で失敗する中途半端な状態になり得る。
- 受け入れているリスク: Secret は `npm run deploy` 全体（テスト・ビルド中の依存も含む）から見える。手順の定義元を1か所にするための判断で、将来 `deploy:ci` を分ける案がある。

### マイグレーションの方針

マイグレーションは追加のみが原則。破壊的変更（列・テーブルの削除や型変更）は2回のリリースに分ける（先にコードを新構造へ対応させてデプロイ、次のリリースで削除）。

- 追加する列は NULL 許可か DEFAULT 付きにする（旧コードがそのまま動くこと）。
- マイグレーション後に deploy が失敗しても DB は戻さず、原因を直して再実行する。

### 戻し方

- Worker: `npx wrangler rollback [VERSION_ID]`（省略すると1つ前のバージョン）。新しいデプロイとして直前バージョンが100%で有効になる。D1 の中身は戻らない。制限（対象は直近100バージョンなど）は[公式](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)を参照。
- D1: Time Travel で時点を指定して復元する（`wrangler d1 time-travel restore input-notebook --timestamp=...`。保存期間は Free で7日、Paid で30日）。復元は DB を上書きするため破壊的。オプションの現行仕様は[公式](https://developers.cloudflare.com/d1/reference/time-travel/)で要確認。

## 収集バッチ用の GitHub 設定

1. GitHub の Settings → Secrets（リポジトリ）に `ANTHROPIC_API_KEY` / `CLOUDFLARE_API_TOKEN`（D1編集権限）/ `CLOUDFLARE_ACCOUNT_ID` / `D1_DATABASE_ID` を登録
2. Actions の `collect` を手動実行（workflow_dispatch）して動作確認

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
