import { describe, expect, it } from "vitest";
import { range } from "./range";

const wed = new Date("2026-12-16T10:00:00Z");

describe("range", () => {
  it("thisWeek is Monday..Sunday containing now", () => {
    expect(range("thisWeek", wed)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });
  it("lastWeek is the previous Monday..Sunday", () => {
    expect(range("lastWeek", wed)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  });
  it("thisMonth is first..last day of the month", () => {
    expect(range("thisMonth", wed)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(range("thisMonth", new Date("2026-02-10T00:00:00Z"))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("a Sunday still belongs to the week that started the previous Monday", () => {
    expect(range("thisWeek", new Date("2026-12-20T23:59:59Z"))).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });
});
