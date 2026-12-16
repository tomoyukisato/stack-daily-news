import { and, desc, eq, gte, lte } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { articles, CHANNELS, digests, type Channel } from "../db/schema";

export type Db = BaseSQLiteDatabase<"sync" | "async", any, any>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function createApp(db: Db) {
  const app = new Hono();

  app.get("/api/articles", async (c) => {
    const { from, to, channel } = c.req.query();
    if (from !== undefined && !DATE_RE.test(from)) return c.json({ error: "invalid from" }, 400);
    if (to !== undefined && !DATE_RE.test(to)) return c.json({ error: "invalid to" }, 400);
    if (from && to && from > to) return c.json({ error: "from is after to" }, 400);
    if (channel !== undefined && !CHANNELS.includes(channel as Channel)) {
      return c.json({ error: "invalid channel" }, 400);
    }

    const conds = [];
    if (from) conds.push(gte(articles.publishedAt, `${from}T00:00:00.000Z`));
    if (to) conds.push(lte(articles.publishedAt, `${to}T23:59:59.999Z`));
    if (channel) conds.push(eq(articles.channel, channel as Channel));

    const rows = await db
      .select()
      .from(articles)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(articles.publishedAt));

    return c.json(rows.map((r) => ({ ...r, keyPoints: parseKeyPoints(r.keyPoints) })));
  });

  app.get("/api/digests", async (c) => {
    const rows = await db
      .select({ weekStart: digests.weekStart, overview: digests.overview })
      .from(digests)
      .orderBy(desc(digests.weekStart));
    return c.json(rows);
  });

  return app;
}

function parseKeyPoints(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
