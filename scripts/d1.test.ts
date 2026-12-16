import { describe, expect, it } from "vitest";
import { createD1Store } from "./d1";

const env = { accountId: "acc", databaseId: "db1", apiToken: "tok" };

function fakeFetch(results: unknown[][] = [[]]) {
  const calls: { url: string; init: any; body: any }[] = [];
  const fn = (async (url: string, init: any) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const rows = results[Math.min(calls.length - 1, results.length - 1)];
    return new Response(JSON.stringify({ success: true, result: [{ success: true, results: rows }] }));
  }) as any;
  return { fn, calls };
}

describe("createD1Store", () => {
  it("existingHashes queries in chunks of <=50 params and merges results", async () => {
    const { fn, calls } = fakeFetch([[{ url_hash: "h1" }], [{ url_hash: "h60" }]]);
    const store = createD1Store(env, fn);
    const hashes = Array.from({ length: 60 }, (_, i) => `h${i + 1}`);
    const found = await store.existingHashes(hashes);
    expect(calls).toHaveLength(2);
    expect(calls[0].body.params).toHaveLength(50);
    expect(calls[1].body.params).toHaveLength(10);
    expect([...found].sort()).toEqual(["h1", "h60"]);
  });

  it("sends bearer auth to the account/database query endpoint", async () => {
    const { fn, calls } = fakeFetch();
    await createD1Store(env, fn).upsertDigest("2026-12-14", "o");
    expect(calls[0].url).toBe("https://api.cloudflare.com/client/v4/accounts/acc/d1/database/db1/query");
    expect(calls[0].init.headers.Authorization).toBe("Bearer tok");
    expect(calls[0].body.params.slice(0, 2)).toEqual(["2026-12-14", "o"]);
    expect(calls[0].body.sql).toMatch(/digests/);
  });

  it("titlesBetween selects titles in the half-open range with bound params", async () => {
    const { fn, calls } = fakeFetch([[{ title: "a" }, { title: "b" }]]);
    const titles = await createD1Store(env, fn).titlesBetween("2026-12-14T00:00:00.000Z", "2026-12-21T00:00:00.000Z");
    expect(titles).toEqual(["a", "b"]);
    expect(calls[0].body.params).toEqual(["2026-12-14T00:00:00.000Z", "2026-12-21T00:00:00.000Z"]);
    expect(calls[0].body.sql).toMatch(/published_at >= \? and published_at < \?/);
  });

  it("throws when the API reports failure", async () => {
    const fn = (async () => new Response(JSON.stringify({ success: false, errors: [{ message: "bad" }] }), { status: 400 })) as any;
    await expect(createD1Store(env, fn).upsertDigest("w", "o")).rejects.toThrow(/bad/);
  });
});
