import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { articles } from "./schema";

function freshDb() {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite);
  migrate(db, { migrationsFolder: "db/migrations" });
  return { sqlite, db };
}

const row = {
  urlHash: "h1",
  url: "https://example.com/a",
  title: "t",
  source: "s",
  channel: "ai-dev" as const,
  publishedAt: "2026-12-14T00:00:00.000Z",
  summary: "sum",
  keyPoints: JSON.stringify(["a"]),
  whyImportant: "w",
};

describe("schema", () => {
  it("creates all six tables", () => {
    const { sqlite } = freshDb();
    const names = sqlite
      .prepare("select name from sqlite_master where type='table'")
      .all()
      .map((r: any) => r.name);
    for (const t of ["feeds", "articles", "digests", "memos", "notes", "themes"]) {
      expect(names).toContain(t);
    }
  });

  it("rejects a second article with the same urlHash", () => {
    const { db } = freshDb();
    db.insert(articles).values(row).run();
    expect(() => db.insert(articles).values(row).run()).toThrow(/UNIQUE/);
  });
});
