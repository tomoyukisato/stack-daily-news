---
name: open-pr
description: Issue に紐づく Pull Request を作る。PR 作成・プルリク作成を頼まれたときに使う。
---

# PR の作成

## 手順

1. **完了の定義を先に確認する**（未達なら PR 前に解消）。
   - 受け入れ条件がすべて確認済み（QA の判定結果を使う）
   - `npm test`（root + web）が通る。実行して結果を確認する（`superpowers:verification-before-completion`）
   - レビュー指摘が解消済み（必須はすべて解消、推奨・nit は対応または見送り理由を明記）。未実施なら `reviewer` エージェントでレビューする（`superpowers:requesting-code-review` は観点の参考にとどめ、別のレビュアーを重ねて起動しない）
   - 影響する文書（CLAUDE.md / README / 設計書）を更新済み
2. **Issue 番号と最後の PR か判定**: Issue 番号 N が不明（読み取れない）ならユーザーに聞く。残タスクは、Issue のタスクチェックリスト（ユーザー/司令塔が渡した本文、またはこのセッションで生成した本文）と完了済みタスクを突き合わせて確認する。Issue を読めなければユーザーに聞く。残タスクがなければ `Closes #N`、残りがあれば `Refs #N`。途中の PR で Issue を閉じない。迷ったらユーザーに確認する。
3. **本文作成**: `.github/pull_request_template.md` の見出しを使う。
   - `## 紐づく Issue`（`Closes #N` または `Refs #N`）
   - `## 対応したタスク`（Issue のタスクとの対応）
   - `## 確認結果`（受け入れ条件ごとの確認、`npm test` の結果）
   - `## 影響する文書`
4. **出力**: `command -v gh` で確認する。使え、branch が push 済みなら `gh pr create --title ... --body-file ...`。使えない、または失敗したら、エラーにせずタイトルと本文の Markdown を出力し、ユーザーに貼ってもらう。
5. コミット・PR 末尾の attribution は harness の指示に従う。
