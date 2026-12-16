import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFeed, urlHash } from "./rss";

const fx = (n: string) => readFileSync(`scripts/fixtures/${n}`, "utf8");
const fetchedAt = new Date("2026-12-16T00:00:00.000Z");

describe("parseFeed", () => {
  it("parses RSS 2.0 and falls back to fetchedAt for missing or invalid dates", () => {
    expect(parseFeed(fx("rss2.xml"), fetchedAt)).toEqual([
      { url: "https://e.com/a1", title: "A one", publishedAt: "2026-12-14T09:00:00.000Z" },
      { url: "https://e.com/a2", title: "No date", publishedAt: fetchedAt.toISOString() },
      { url: "https://e.com/a3", title: "Bad date", publishedAt: fetchedAt.toISOString() },
    ]);
  });

  it("parses Atom", () => {
    expect(parseFeed(fx("atom.xml"), fetchedAt)).toEqual([
      { url: "https://e.com/b1", title: "Atom one", publishedAt: "2026-12-13T01:02:03.000Z" },
    ]);
  });

  it("parses RSS 1.0 (rdf) with dc:date", () => {
    expect(parseFeed(fx("rdf.xml"), fetchedAt)).toEqual([
      { url: "https://e.com/c1", title: "Rdf one", publishedAt: "2026-12-11T20:00:00.000Z" },
    ]);
  });

  it("decodes numeric character references in titles", () => {
    const xml = '<rss version="2.0"><channel><item><title>&#x30B3;&#x30FC;&#12489; &amp; Co</title><link>https://e.com/x</link></item></channel></rss>';
    expect(parseFeed(xml, fetchedAt)[0].title).toBe("コード & Co");
  });

  it("throws on non-feed input", () => {
    expect(() => parseFeed("<html><body>nope</body></html>", fetchedAt)).toThrow();
  });
});

describe("urlHash", () => {
  it("is stable for the same URL and differs for different URLs", () => {
    expect(urlHash("https://e.com/x")).toBe(urlHash("https://e.com/x"));
    expect(urlHash("https://e.com/x")).not.toBe(urlHash("https://e.com/y"));
    expect(urlHash("https://e.com/x")).toMatch(/^[0-9a-f]{64}$/);
  });
});
