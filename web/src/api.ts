export type Channel = "wrestling" | "ai-dev" | "other";

export interface Article {
  id: number;
  url: string;
  title: string;
  source: string;
  channel: Channel;
  publishedAt: string;
  summary: string;
  keyPoints: string[];
  whyImportant: string;
}

export interface Digest {
  weekStart: string;
  overview: string;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export function fetchArticles(q: { from: string; to: string; channel?: Channel }): Promise<Article[]> {
  const qs = new URLSearchParams({ from: q.from, to: q.to });
  if (q.channel) qs.set("channel", q.channel);
  return getJson(`/api/articles?${qs}`);
}

export const fetchDigests = (): Promise<Digest[]> => getJson("/api/digests");
