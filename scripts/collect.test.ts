import { describe, expect, it } from "vitest";
import { mondayOf, runCollect, type Store } from "./collect";
import { urlHash } from "./rss";

const rss = (items: [string, string][]) =>
  `<rss version="2.0"><channel>${items
    .map(([t, u]) => `<item><title>${t}</title><link>${u}</link><pubDate>Mon, 14 Dec 2026 09:00:00 GMT</pubDate></item>`)
    .join("")}</channel></rss>`;

function fakeStore(existing: string[] = []) {
  const hashes = new Set(existing);
  const inserted: any[] = [];
  const digests: [string, string][] = [];
  const store: Store = {
    existingHashes: async (hs) => new Set(hs.filter((h) => hashes.has(h))),
    insertArticle: async (row) => {
      hashes.add(row.urlHash);
      inserted.push(row);
    },
    upsertDigest: async (w, o) => void digests.push([w, o]),
  };
  return { store, inserted, digests };
}

function fakeClient() {
  let calls = 0;
  const client = {
    messages: {
      create: async (req: any) => {
        calls++;
        const isOverview = String(req.messages?.[0]?.content).includes("総括");
        return {
          content: [
            {
              type: "text",
              text: isOverview ? "今週の総括" : '{"summary":"s","keyPoints":["k"],"whyImportant":"w"}',
            },
          ],
        };
      },
    },
  } as any;
  return { client, calls: () => calls };
}

const now = new Date("2026-12-16T00:00:00.000Z");
const feeds = [
  { name: "F1", url: "https://f1/rss", channel: "wrestling" as const },
  { name: "F2", url: "https://f2/rss", channel: "ai-dev" as const },
];

describe("runCollect", () => {
  it("keeps going when one feed fails and reports it", async () => {
    const { store, inserted } = fakeStore();
    const { client } = fakeClient();
    const res = await runCollect({
      feeds,
      fetchText: async (u) => {
        if (u === "https://f1/rss") throw new Error("boom");
        return rss([["T2", "https://e.com/2"]]);
      },
      client, model: "m", store, now,
    });
    expect(res).toMatchObject({ added: 1, skipped: 0, failedFeeds: ["F1"] });
    expect(inserted[0]).toMatchObject({ channel: "ai-dev", source: "F2", url: "https://e.com/2" });
  });

  it("does not summarize articles whose hash already exists", async () => {
    const { store, inserted } = fakeStore([urlHash("https://e.com/1")]);
    const { client, calls } = fakeClient();
    const res = await runCollect({
      feeds: [feeds[0]],
      fetchText: async () => rss([["T1", "https://e.com/1"], ["T2", "https://e.com/2"]]),
      client, model: "m", store, now,
    });
    expect(res).toMatchObject({ added: 1, skipped: 1 });
    expect(inserted).toHaveLength(1);
    expect(calls()).toBe(2); // 1 summary + 1 weekly overview
  });

  it("is idempotent: a second run adds nothing and calls no API", async () => {
    const { store, inserted, digests } = fakeStore();
    const { client, calls } = fakeClient();
    const deps = {
      feeds: [feeds[0]],
      fetchText: async () => rss([["T1", "https://e.com/1"]]),
      client, model: "m", store, now,
    };
    await runCollect(deps);
    const callsAfterFirst = calls();
    const second = await runCollect(deps);
    expect(second).toMatchObject({ added: 0, skipped: 1 });
    expect(inserted).toHaveLength(1);
    expect(calls()).toBe(callsAfterFirst);
    expect(digests).toEqual([["2026-12-14", "今週の総括"]]);
  });

  it("dedupes the same URL appearing in two feeds within one run", async () => {
    const { store, inserted } = fakeStore();
    const { client } = fakeClient();
    await runCollect({
      feeds,
      fetchText: async () => rss([["T", "https://e.com/same"]]),
      client, model: "m", store, now,
    });
    expect(inserted).toHaveLength(1);
  });

  it("skips an article whose summarization fails, without aborting the run", async () => {
    const { store, inserted } = fakeStore();
    const client = { messages: { create: async () => ({ content: [{ type: "text", text: "garbage" }] }) } } as any;
    const res = await runCollect({
      feeds: [feeds[0]],
      fetchText: async () => rss([["T1", "https://e.com/1"]]),
      client, model: "m", store, now,
    });
    expect(res).toMatchObject({ added: 0, failedArticles: 1 });
    expect(inserted).toHaveLength(0);
  });
});

describe("mondayOf", () => {
  it("returns the Monday (UTC date) of the week", () => {
    expect(mondayOf(new Date("2026-12-16T10:00:00Z"))).toBe("2026-12-14"); // Wed
    expect(mondayOf(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14"); // Mon
    expect(mondayOf(new Date("2026-12-20T23:59:59Z"))).toBe("2026-12-14"); // Sun
  });
});
