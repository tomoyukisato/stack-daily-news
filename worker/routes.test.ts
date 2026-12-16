import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { articles, digests } from "../db/schema";
import { createApp } from "./routes";

const mk = (n: number, channel: "wrestling" | "ai-dev" | "other", publishedAt: string) => ({
  urlHash: `h${n}`,
  url: `https://example.com/${n}`,
  title: `title ${n}`,
  source: "src",
  channel,
  publishedAt,
  summary: `sum ${n}`,
  keyPoints: JSON.stringify([`p${n}a`, `p${n}b`]),
  whyImportant: `why ${n}`,
});

let db: ReturnType<typeof drizzle>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "db/migrations" });
  app = createApp(db);
});

const get = async (path: string) => {
  const res = await app.request(path);
  return { status: res.status, body: (await res.json()) as any };
};

function seed() {
  db.insert(articles)
    .values([
      mk(1, "wrestling", "2026-12-08T10:00:00.000Z"),
      mk(2, "ai-dev", "2026-12-10T10:00:00.000Z"),
      mk(3, "ai-dev", "2026-12-14T23:30:00.000Z"),
    ])
    .run();
}

describe("GET /api/articles", () => {
  it("returns [] for an empty database", async () => {
    expect(await get("/api/articles")).toEqual({ status: 200, body: [] });
  });

  it("returns articles newest first with keyPoints parsed to string[]", async () => {
    seed();
    const { body } = await get("/api/articles");
    expect(body.map((a: any) => a.title)).toEqual(["title 3", "title 2", "title 1"]);
    expect(body[0].keyPoints).toEqual(["p3a", "p3b"]);
  });

  it("filters by from/to inclusive of the whole 'to' day", async () => {
    seed();
    const { body } = await get("/api/articles?from=2026-12-09&to=2026-12-14");
    expect(body.map((a: any) => a.title)).toEqual(["title 3", "title 2"]);
  });

  it("filters by channel", async () => {
    seed();
    const { body } = await get("/api/articles?channel=wrestling");
    expect(body.map((a: any) => a.title)).toEqual(["title 1"]);
  });

  it("returns 400 for an unknown channel", async () => {
    expect((await get("/api/articles?channel=bogus")).status).toBe(400);
  });

  it("returns 400 when from is after to", async () => {
    expect((await get("/api/articles?from=2026-12-14&to=2026-12-01")).status).toBe(400);
  });

  it("returns 400 for a malformed date", async () => {
    expect((await get("/api/articles?from=yesterday")).status).toBe(400);
  });
});

describe("GET /api/digests", () => {
  it("returns digests newest week first", async () => {
    db.insert(digests)
      .values([
        { weekStart: "2026-12-01", overview: "old" },
        { weekStart: "2026-12-08", overview: "new" },
      ])
      .run();
    expect(await get("/api/digests")).toEqual({
      status: 200,
      body: [
        { weekStart: "2026-12-08", overview: "new" },
        { weekStart: "2026-12-01", overview: "old" },
      ],
    });
  });
});
