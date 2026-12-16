import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import type { Channel, NewArticle } from "../db/schema";
import { createD1Store } from "./d1";
import { parseFeed, urlHash } from "./rss";
import { summarize, weeklyOverview } from "./summarize";

export interface Feed {
  name: string;
  url: string;
  channel: Channel;
}

export type ArticleRow = Omit<NewArticle, "id" | "createdAt">;

export interface Store {
  existingHashes(hashes: string[]): Promise<Set<string>>;
  insertArticle(row: ArticleRow): Promise<void>;
  upsertDigest(weekStart: string, overview: string): Promise<void>;
  /** titles of stored articles with fromIso <= published_at < toIso, oldest first */
  titlesBetween(fromIso: string, toIso: string): Promise<string[]>;
}

export interface CollectDeps {
  feeds: Feed[];
  fetchText: (url: string) => Promise<string>;
  client: Pick<Anthropic, "messages">;
  model: string;
  store: Store;
  now: Date;
  maxPerFeed?: number;
}

export interface CollectResult {
  added: number;
  skipped: number;
  failedFeeds: string[];
  failedArticles: number;
  failedOverviews: number;
}

export function mondayOf(d: Date): string {
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return m.toISOString().slice(0, 10);
}

export async function runCollect(deps: CollectDeps): Promise<CollectResult> {
  const { feeds, fetchText, client, model, store, now, maxPerFeed = 10 } = deps;
  const result: CollectResult = { added: 0, skipped: 0, failedFeeds: [], failedArticles: 0, failedOverviews: 0 };
  const seen = new Set<string>();
  const candidates: { feed: Feed; url: string; title: string; publishedAt: string; hash: string }[] = [];

  for (const feed of feeds) {
    try {
      const items = parseFeed(await fetchText(feed.url), now).slice(0, maxPerFeed);
      for (const it of items) {
        const hash = urlHash(it.url);
        if (seen.has(hash)) continue;
        seen.add(hash);
        candidates.push({ feed, ...it, hash });
      }
    } catch (e) {
      console.error(`feed failed: ${feed.name}: ${(e as Error).message}`);
      result.failedFeeds.push(feed.name);
    }
  }

  const existing = await store.existingHashes(candidates.map((c) => c.hash));
  const touchedWeeks = new Set<string>();
  for (const c of candidates) {
    if (existing.has(c.hash)) {
      result.skipped++;
      continue;
    }
    try {
      const s = await summarize(client, model, { title: c.title, url: c.url });
      await store.insertArticle({
        urlHash: c.hash,
        url: c.url,
        title: c.title,
        source: c.feed.name,
        channel: c.feed.channel,
        publishedAt: c.publishedAt,
        summary: s.summary,
        keyPoints: JSON.stringify(s.keyPoints),
        whyImportant: s.whyImportant,
      });
      result.added++;
      touchedWeeks.add(mondayOf(new Date(c.publishedAt)));
    } catch (e) {
      console.error(`article failed: ${c.url}: ${(e as Error).message}`);
      result.failedArticles++;
    }
  }

  // 週の総括は、その週に公開された保存済み記事すべてから作り直す（週は記事の公開日で決める）
  for (const weekStart of touchedWeeks) {
    try {
      const from = new Date(`${weekStart}T00:00:00.000Z`);
      const to = new Date(from.getTime() + 7 * 24 * 3600 * 1000);
      const titles = await store.titlesBetween(from.toISOString(), to.toISOString());
      await store.upsertDigest(weekStart, await weeklyOverview(client, model, titles));
    } catch (e) {
      console.error(`overview failed: ${weekStart}: ${(e as Error).message}`);
      result.failedOverviews++;
    }
  }
  return result;
}

/** 0 = 正常。要約が全滅（APIキー/モデル誤り等）や総括の失敗でもActionsを赤にする。 */
export function exitCodeFor(r: CollectResult, feedCount: number): number {
  if (feedCount > 0 && r.failedFeeds.length === feedCount) return 1;
  if (r.added === 0 && r.failedArticles > 0) return 1;
  if (r.failedOverviews > 0) return 1;
  return 0;
}

async function main() {
  const need = (k: string) => {
    const v = process.env[k];
    if (!v) throw new Error(`missing env ${k}`);
    return v;
  };
  const feeds: Feed[] = JSON.parse(readFileSync("feeds.json", "utf8"));
  const res = await runCollect({
    feeds,
    fetchText: async (url) => {
      const r = await fetch(url, { headers: { "User-Agent": "input-notebook-collector" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    },
    client: new Anthropic({ apiKey: need("ANTHROPIC_API_KEY") }),
    model: process.env.SUMMARY_MODEL ?? "claude-haiku-5-5",
    store: createD1Store({
      accountId: need("CLOUDFLARE_ACCOUNT_ID"),
      databaseId: need("D1_DATABASE_ID"),
      apiToken: need("CLOUDFLARE_API_TOKEN"),
    }),
    now: new Date(),
  });
  console.log(JSON.stringify(res));
  process.exitCode = exitCodeFor(res, feeds.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
