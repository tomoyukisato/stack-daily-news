import { createHash } from "node:crypto";
import { XMLParser } from "fast-xml-parser";

export interface ParsedItem {
  url: string;
  title: string;
  publishedAt: string;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", htmlEntities: true });

const arr = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const text = (v: any): string =>
  typeof v === "string" || typeof v === "number" ? String(v).trim() : String(v?.["#text"] ?? "").trim();

function linkOf(item: any): string {
  const l = item.link;
  if (typeof l === "string") return l.trim();
  const links = arr<any>(l);
  const alt = links.find((x) => x?.["@_rel"] === undefined || x["@_rel"] === "alternate") ?? links[0];
  return String(alt?.["@_href"] ?? text(alt)).trim();
}

function dateOf(item: any, fetchedAt: Date): string {
  const raw = text(item.pubDate ?? item["dc:date"] ?? item.published ?? item.updated);
  const d = raw ? new Date(raw) : fetchedAt;
  return (Number.isNaN(d.getTime()) ? fetchedAt : d).toISOString();
}

export function parseFeed(xml: string, fetchedAt: Date): ParsedItem[] {
  const doc = parser.parse(xml);
  const items: any[] | undefined = doc.rss
    ? arr(doc.rss.channel?.item)
    : doc.feed
      ? arr(doc.feed.entry)
      : doc["rdf:RDF"]
        ? arr(doc["rdf:RDF"].item)
        : undefined;
  if (!items) throw new Error("not an RSS/Atom feed");
  return items
    .map((it) => ({ url: linkOf(it), title: text(it.title), publishedAt: dateOf(it, fetchedAt) }))
    .filter((i) => i.url && i.title);
}

export const urlHash = (url: string): string => createHash("sha256").update(url).digest("hex");
