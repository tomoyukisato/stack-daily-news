# AI開発体制 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 5役のサブエージェント、チケット駆動の Skills、Issue/PR テンプレート、CLAUDE.md の開発体制節を整える。

**Architecture:** 役割は `.claude/agents/*.md`、手順は `.claude/skills/*/SKILL.md`、GitHub 側は `.github/` のテンプレートで表す。司令塔はメインセッションで、サブエージェント同士は直接呼ばず、成果物（設計メモ・差分・指摘）で受け渡す。プロジェクト規約は CLAUDE.md を参照させ、重複して書かない。

**Tech Stack:** Markdown（YAML frontmatter）、GitHub Issue Forms（YAML）。コード変更なし。

**Spec:** `docs/specs/2026-12-16-ai-dev-team-design.md`

## Global Constraints

- 文書・エージェント指示・テンプレートはすべて日本語。
- 設計書は `docs/specs/`、実装計画は `docs/plans/` に置く（`docs/superpowers/` は使わない）。
- アーキテクト / レビュアーは編集不可（tools に Edit・Write を含めない）。QA はテスト実行のみ可、ソースは編集しない。
- 合意ゲート: Issue のタスクをユーザーが承認するまで実装に着手しない。
- 1 Issue に複数 PR 可。途中の PR は `Refs #N`、最後の PR のみ `Closes #N`。
- 分割の目安: 受け入れ条件が5項目超、または1つの PR に収まらない独立した価値が混在。最終判断はユーザー。
- 完了の定義: 受け入れ条件がすべて確認済み / `npm test` が通る / レビュー指摘が解消済み / 影響する文書を更新済み。
- `gh` 未導入・remote 未設定のため、Issue 本文は Markdown 出力にフォールバックできること。
- agent は既存の superpowers / プラグイン skills を呼び出す形にし、作り直さない。
- CLAUDE.md の既存内容（構成・規約・コマンド）を agent ファイルに複写しない。

## Review Focus

- `gh` がない環境: `write-issue` / `open-pr` が失敗せず、Markdown を出力してユーザーに貼るよう案内する。
- 小さすぎる依頼（1行修正）に全役割を強制しない: `ticket-flow` に省略規則（ユーザー了解のうえ）がある。
- 巨大な Issue: 受け入れ条件が6項目以上のとき、`write-issue` が分割案を提示する。
- 複数 PR の最終判定: 最後の PR だけ `Closes` になる（途中 PR で Issue が閉じない）。
- 読み取り専用 agent が編集してしまう: tools の定義で防ぎ、Bash は読み取り系コマンドのみと明記する。

---

## 検証の共通手順（各タスクの検証ステップで使う）

agent / skill ファイルの frontmatter 検証コマンド（以降「検証A」）:

```bash
for f in .claude/agents/*.md; do
  head -1 "$f" | grep -q '^---$' && grep -q '^name:' "$f" && grep -q '^description:' "$f" && echo "OK $f" || echo "NG $f"
done
```

期待: 作成済み全ファイルが `OK`。

---

### Task 1: 読み取り専用エージェント（architect / reviewer）

**Files:**
- Create: `.claude/agents/architect.md`
- Create: `.claude/agents/reviewer.md`

**Interfaces:**
- Produces: agent 名 `architect`, `reviewer`。architect の出力形式は「設計方針 / 影響範囲 / タスク分解（1タスク=1PRの粒度） / 分割案（要否と理由）」。reviewer の出力形式は「指摘一覧（重大度: 必須/推奨/nit、ファイル:行、理由、修正案）と受け入れ条件ごとの充足判定」。後続の skills はこの見出しを参照する。

- [ ] **Step 1: `architect.md` を作成**
  frontmatter: `name: architect` / `description:` 設計方針とタスク分解、Issue 分割判断が必要なときに使う、と1〜2文 / `tools: Read, Grep, Glob`。
  本文の節: 役割、入力（Issue番号または要求文）、手順（CLAUDE.md と `docs/specs/` を読む → 影響範囲の特定 → 方針を2案以上比較 → タスク分解 → 分割判断）、出力形式（上記）、やらないこと（コード編集、実装、CLAUDE.md の設計書・計画とコードの食い違いを勝手に直す — ユーザーへ報告）。

- [ ] **Step 2: `reviewer.md` を作成**
  frontmatter: `name: reviewer` / `tools: Read, Grep, Glob, Bash` / `description:` 差分を Issue の受け入れ条件と規約に照らして指摘する。
  本文の節: 役割、入力（Issue番号 + PR または差分範囲）、観点（受け入れ条件・CLAUDE.md の「守るべき決まり」・正確性・セキュリティ・テストの妥当性）、Bash は `git diff` / `git log` / `git show` など読み取り系のみと明記、出力形式（上記）、やらないこと（編集、指摘のない称賛の水増し）。

- [ ] **Step 3: 検証Aを実行**
  Run: 検証A
  Expected: `OK .claude/agents/architect.md` と `OK .claude/agents/reviewer.md`。
  追加: `grep -E '^tools:.*(Edit|Write)' .claude/agents/architect.md .claude/agents/reviewer.md` が何も出力しない。

- [ ] **Step 4: Commit**
  ```bash
  git add .claude/agents/architect.md .claude/agents/reviewer.md
  git commit -m "add architect and reviewer agents"
  ```

### Task 2: 編集可能エージェント（programmer / designer）

**Files:**
- Create: `.claude/agents/programmer.md`
- Create: `.claude/agents/designer.md`

**Interfaces:**
- Consumes: Task 1 の architect 出力（タスク分解）。
- Produces: agent 名 `programmer`, `designer`。出力は「変更ファイル / 実行したテストと結果 / 受け入れ条件との対応 / 未解決事項」。

- [ ] **Step 1: `programmer.md` を作成**
  frontmatter: `name: programmer` / `tools:` 省略（全ツール継承）/ `description:` 合意済みタスクを TDD で実装する。
  本文の節: 役割、入力（Issue番号とタスク1つ）、手順（`superpowers:test-driven-development` に従う → 失敗するテスト → 実装 → `npm test`（root と web）→ コミット）、前提確認（Issue のタスクが合意済みでなければ着手せず報告）、守る規約は CLAUDE.md を参照、出力形式（上記）、やらないこと（タスク外の変更、設計書・計画とコードの食い違いを勝手に直す）。

- [ ] **Step 2: `designer.md` を作成**
  frontmatter: `name: designer` / `tools: Read, Grep, Glob, Edit, Write, Bash` / `description:` `web/` の画面・操作・アクセシビリティの設計と実装。
  本文の節: 役割、入力、手順（既存の `web/` のスタイルに合わせる → 画面・状態（空・読み込み・エラー）・操作を先に文章で提示 → 実装 → フロントのテスト `(cd web && npx vitest run)`）、編集範囲は `web/` のみ（API・DB・scripts は触らない）、出力形式（programmer と同じ）。

- [ ] **Step 3: 検証Aを実行**
  Expected: 4ファイルすべて `OK`。`programmer.md` / `designer.md` の本文に `CLAUDE.md` への参照が1回以上ある（`grep -c CLAUDE.md` が 1 以上）。

- [ ] **Step 4: Commit**
  ```bash
  git add .claude/agents/programmer.md .claude/agents/designer.md
  git commit -m "add programmer and designer agents"
  ```

### Task 3: QA エージェント

**Files:**
- Create: `.claude/agents/qa.md`

**Interfaces:**
- Consumes: Issue の受け入れ条件、programmer / designer の出力。
- Produces: agent 名 `qa`。出力は「受け入れ条件ごとの判定（満たす/満たさない/確認不能）と根拠（実行コマンド・結果）/ 追加すべきテスト観点 / 再現手順（不具合時）」。

- [ ] **Step 1: `qa.md` を作成**
  frontmatter: `name: qa` / `tools: Read, Grep, Glob, Bash` / `description:` 受け入れ条件を1つずつ検証し、テスト観点を洗い出す。
  本文の節: 役割、入力、手順（受け入れ条件を1つずつ検証 → `npm test` と `(cd web && npx vitest run)` の実行 → 異常系・境界値の観点出し）、Bash は テスト・ビルド・読み取り系のみ（ソース編集コマンドは使わない）、テスト追加が必要なら編集せず指摘として programmer へ戻す、「確認不能」は正直にそう書く、出力形式（上記）。

- [ ] **Step 2: 検証Aを実行**
  Expected: 5ファイルすべて `OK`。`grep -E '^tools:.*(Edit|Write)' .claude/agents/qa.md` が何も出力しない。

- [ ] **Step 3: Commit**
  ```bash
  git add .claude/agents/qa.md
  git commit -m "add qa agent"
  ```

### Task 4: GitHub の Issue / PR テンプレート

**Files:**
- Create: `.github/ISSUE_TEMPLATE/feature.yml`
- Create: `.github/ISSUE_TEMPLATE/bug.yml`
- Create: `.github/ISSUE_TEMPLATE/config.yml`
- Create: `.github/pull_request_template.md`

**Interfaces:**
- Produces: Issue 本文の見出し（`write-issue` が同じ見出しで Markdown を出力する）: `## 要求` / `## 受け入れ条件` / `## 設計方針` / `## タスク`。bug は `## 再現手順` / `## 期待する動作` / `## 受け入れ条件` / `## タスク`。PR 本文の見出し: `## 紐づく Issue` / `## 対応したタスク` / `## 確認結果` / `## 影響する文書`。

- [ ] **Step 1: Issue Forms を作成**
  `feature.yml`: `name: 機能 / 変更`、`labels: [feature]`、body の textarea 4つ（id: request, acceptance, design, tasks。すべて `required: true`、tasks は `- [ ]` のチェックリスト形式を placeholder で示す）。
  `bug.yml`: `labels: [bug]`、textarea（reproduce, expected, acceptance, tasks）。
  `config.yml`: `blank_issues_enabled: false`。

- [ ] **Step 2: PR テンプレートを作成**
  上記4見出し。`紐づく Issue` に「途中の PR は `Refs #N`、最後の PR のみ `Closes #N`」の注記を入れる。

- [ ] **Step 3: YAML の構文を検証**
  Run: `python3 -c "import yaml,glob; [yaml.safe_load(open(f)) for f in glob.glob('.github/ISSUE_TEMPLATE/*.yml')]; print('ok')"`
  Expected: `ok`（PyYAML がなければ `npx --yes js-yaml .github/ISSUE_TEMPLATE/feature.yml >/dev/null` で代替し、3ファイルとも終了コード 0）。

- [ ] **Step 4: Commit**
  ```bash
  git add .github/ISSUE_TEMPLATE .github/pull_request_template.md
  git commit -m "add issue and pull request templates"
  ```

### Task 5: チケット運用 Skills（write-issue / open-pr / ticket-flow）

**Files:**
- Create: `.claude/skills/write-issue/SKILL.md`
- Create: `.claude/skills/open-pr/SKILL.md`
- Create: `.claude/skills/ticket-flow/SKILL.md`

**Interfaces:**
- Consumes: Task 1〜3 の agent 名、Task 4 のテンプレート見出し。
- Produces: skill 名 `write-issue`, `open-pr`, `ticket-flow`。CLAUDE.md（Task 6）がこの3つを参照する。

- [ ] **Step 1: `write-issue/SKILL.md` を作成**
  frontmatter: `name: write-issue` / `description:` 要求から Issue 本文（要求・受け入れ条件・設計方針・タスク）を作り、分割要否を判断する。起票・Issue作成・チケット化を頼まれたときに使う。
  内容: 1) 要求を聞き取り不足があれば質問 2) `architect` に設計方針・タスク分解・分割案を依頼 3) 受け入れ条件が5項目超、または独立した価値が混在するなら分割案を提示（最終判断はユーザー）4) Task 4 の見出しで本文を作成 5) `gh` が使え、remote があれば `gh issue create`、なければ Markdown をそのまま出力してユーザーに貼ってもらう 6) タスクの承認を取るまで実装しない旨を明記。

- [ ] **Step 2: `open-pr/SKILL.md` を作成**
  frontmatter: `name: open-pr` / `description:` Issue に紐づく PR を作る。PR 作成を頼まれたときに使う。
  内容: 完了の定義を先に確認（`npm test` 通過、受け入れ条件の確認結果）→ 最後の PR かを判定（残タスクがなければ `Closes #N`、あれば `Refs #N`）→ PR テンプレートの見出しで本文作成 → `gh` が使えれば `gh pr create`、なければ本文を出力 → コミット・PR 末尾の attribution は harness の指示に従う。

- [ ] **Step 3: `ticket-flow/SKILL.md` を作成**
  frontmatter: `name: ticket-flow` / `description:` Issue 起点で機能開発を進める全体フロー。新機能・不具合対応を始めるときに使う。
  内容: 設計書「フロー」の1〜8を、どの agent をいつ呼ぶかとして記述（起票=write-issue → 設計=architect/designer → 分割判断 → 合意ゲート → 実装=programmer → 検証=qa → レビュー=reviewer → 完了=open-pr）。呼び出しは常にメインセッションが行い、前段の成果物を次の agent の入力として渡す。省略規則（小さな修正はユーザー了解のうえ一部の役割を省略）と、完了の定義。

- [ ] **Step 4: frontmatter を検証**
  Run: `for f in .claude/skills/*/SKILL.md; do head -1 "$f" | grep -q '^---$' && grep -q '^name:' "$f" && grep -q '^description:' "$f" && echo "OK $f" || echo "NG $f"; done`
  Expected: 3ファイルすべて `OK`。`grep -c 'gh' .claude/skills/write-issue/SKILL.md` が 1 以上、`grep -c 'Refs' .claude/skills/open-pr/SKILL.md` が 1 以上。

- [ ] **Step 5: Commit**
  ```bash
  git add .claude/skills
  git commit -m "add ticket-driven skills"
  ```

### Task 6: CLAUDE.md・README の更新と動作確認

**Files:**
- Modify: `CLAUDE.md`（「開発体制」節を `## 守るべき決まり` の前に追加）
- Modify: `README.md`（末尾に「GitHub 連携の準備」節を追加）

**Interfaces:**
- Consumes: Task 1〜5 の agent / skill 名。

- [ ] **Step 1: CLAUDE.md に「開発体制」節を追加**
  内容: 役割一覧と使い分けの表（architect / designer / programmer / qa / reviewer、各1行）、チケット運用の要点（Issue に要求・受け入れ条件・設計方針・タスク、タスク合意までは着手しない、複数 PR 可、大きければ分割）、起点は `ticket-flow` skill、完了の定義（Global Constraints と同じ4項目）。agent ファイルの詳細は複写せず `.claude/agents/` を指す。

- [ ] **Step 2: README に「GitHub 連携の準備」節を追加**
  内容: remote の設定（`git remote add origin <URL>` と push）、`gh` の導入と `gh auth login`、ラベル `feature` `bug` の作成コマンド（`gh label create`）。それまでは Issue 本文が Markdown 出力になることを1行で記す。

- [ ] **Step 3: 動作確認（スモークテスト）**
  新しい agent は新規セッションで読み込まれるため、VS Code のセッションを開き直してから実施する。
  1. `architect` を呼び、「Issue: メモ機能の追加」を題材に、出力が Task 1 の出力形式の4見出しを持つこと。
  2. `reviewer` を呼び、直近コミットの差分をレビューさせ、ファイルを編集できないこと（Edit が使えないこと）を確認。
  3. `/write-issue` を実行し、`gh` なしで Markdown が出力されること。
  Expected: 3つとも期待どおり。外れた場合は該当 agent / skill の本文を直して再実行。

- [ ] **Step 4: Commit**
  ```bash
  git add CLAUDE.md README.md
  git commit -m "document dev team and ticket workflow in CLAUDE.md and README"
  ```
