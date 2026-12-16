import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const article = {
  id: 1,
  url: "https://example.com/a",
  title: "新技術が登場",
  source: "Zenn",
  channel: "ai-dev",
  publishedAt: "2026-12-15T10:00:00.000Z",
  summary: "要約です",
  keyPoints: ["要点1", "要点2"],
  whyImportant: "重要な理由",
};

function mockApi(articles: unknown[] = [article], digests: unknown[] = [{ weekStart: "2026-12-14", overview: "今週の総括テキスト" }]) {
  const fn = vi.fn(async (url: string) => {
    const body = url.startsWith("/api/digests") ? digests : articles;
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const now = new Date("2026-12-16T10:00:00Z");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("shows the weekly overview and a full article card", async () => {
    mockApi();
    render(<App now={now} />);
    expect(await screen.findByText("今週の総括テキスト")).toBeTruthy();
    expect(await screen.findByText("新技術が登場")).toBeTruthy();
    const card = within(screen.getByRole("article"));
    expect(card.getByText("Zenn")).toBeTruthy();
    expect(card.getByText("AI・開発")).toBeTruthy();
    expect(card.getByText("2026-12-15")).toBeTruthy();
    expect(card.getByText("要約です")).toBeTruthy();
    expect(card.getByText("要点1")).toBeTruthy();
    expect(card.getByText(/重要な理由/)).toBeTruthy();
    expect(card.getByRole("link", { name: /元記事/ }).getAttribute("href")).toBe("https://example.com/a");
  });

  it("requests the current week range on load", async () => {
    const fn = mockApi();
    render(<App now={now} />);
    await screen.findByText("新技術が登場");
    expect(fn).toHaveBeenCalledWith("/api/articles?from=2026-12-14&to=2026-12-20");
  });

  it("shows an empty state when there are no articles", async () => {
    mockApi([], []);
    render(<App now={now} />);
    expect(await screen.findByText("記事がありません")).toBeTruthy();
  });

  it("adds channel to the query when a channel is selected", async () => {
    const fn = mockApi();
    render(<App now={now} />);
    await screen.findByText("新技術が登場");
    await userEvent.click(screen.getByRole("button", { name: "プロレス" }));
    await waitFor(() =>
      expect(fn).toHaveBeenCalledWith("/api/articles?from=2026-12-14&to=2026-12-20&channel=wrestling"),
    );
  });

  it("switches the period", async () => {
    const fn = mockApi();
    render(<App now={now} />);
    await screen.findByText("新技術が登場");
    await userEvent.click(screen.getByRole("button", { name: "先週" }));
    await waitFor(() => expect(fn).toHaveBeenCalledWith("/api/articles?from=2026-12-07&to=2026-12-13"));
  });

  it("shows an error message when the API fails, instead of crashing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 500 })));
    render(<App now={now} />);
    expect(await screen.findByText(/読み込みに失敗/)).toBeTruthy();
  });

  it("renders memo and note buttons as disabled placeholders", async () => {
    mockApi();
    render(<App now={now} />);
    await screen.findByText("新技術が登場");
    expect((screen.getByRole("button", { name: "メモを書く" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "ネタ帳に追加" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
