import type { Store } from "./collect";

export interface D1Env {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

type FetchFn = typeof fetch;

export function createD1Store(env: D1Env, fetchFn: FetchFn = fetch): Store {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.accountId}/d1/database/${env.databaseId}/query`;

  async function query(sql: string, params: unknown[]): Promise<any[]> {
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sql, params }),
    });
    const json: any = await res.json();
    if (!res.ok || !json.success) {
      const msg = (json.errors ?? []).map((e: any) => e.message).join("; ") || `HTTP ${res.status}`;
      throw new Error(`D1 query failed: ${msg}`);
    }
    return json.result?.[0]?.results ?? [];
  }

  return {
    async existingHashes(hashes) {
      const found = new Set<string>();
      for (let i = 0; i < hashes.length; i += 50) {
        const chunk = hashes.slice(i, i + 50);
        const rows = await query(
          `select url_hash from articles where url_hash in (${chunk.map(() => "?").join(",")})`,
          chunk,
        );
        for (const r of rows) found.add(r.url_hash);
      }
      return found;
    },
    async insertArticle(r) {
      await query(
        `insert into articles (url_hash, url, title, source, channel, published_at, summary, key_points, why_important, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict(url_hash) do nothing`,
        [r.urlHash, r.url, r.title, r.source, r.channel, r.publishedAt, r.summary, r.keyPoints, r.whyImportant, new Date().toISOString()],
      );
    },
    async titlesBetween(fromIso, toIso) {
      const rows = await query(
        "select title from articles where published_at >= ? and published_at < ? order by published_at",
        [fromIso, toIso],
      );
      return rows.map((r) => r.title);
    },
    async upsertDigest(weekStart, overview) {
      await query(
        `insert into digests (week_start, overview, created_at) values (?, ?, ?)
         on conflict(week_start) do update set overview = excluded.overview`,
        [weekStart, overview, new Date().toISOString()],
      );
    },
  };
}
