import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fD, fDT, fAgo, fC } from "./formatters";

describe("formatters", () => {
  describe("fC (currency FCFA)", () => {
    it("returns em-dash for nullish", () => {
      expect(fC(null)).toBe("—");
      expect(fC(undefined)).toBe("—");
    });
    it("formats integers with FR thousands and FCFA suffix", () => {
      expect(fC(0)).toMatch(/0\s?FCFA/);
      // Intl uses U+202F (narrow no-break space) as thousands separator in fr-FR.
      expect(fC(1500000).replace(/\s/g, " ")).toBe("1 500 000 FCFA");
    });
    it("rounds decimals to 0 fraction digits", () => {
      expect(fC(1234.7).replace(/\s/g, " ")).toBe("1 235 FCFA");
    });
  });

  describe("fD / fDT", () => {
    it("returns em-dash for nullish", () => {
      expect(fD(null)).toBe("—");
      expect(fDT(undefined)).toBe("—");
    });
    it("formats a valid ISO date in fr-FR", () => {
      const out = fD("2026-01-15T10:30:00Z");
      expect(out).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    });
  });

  describe("fAgo", () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-06-14T12:00:00Z")); });
    afterEach(() => { vi.useRealTimers(); });
    it("returns em-dash for nullish", () => { expect(fAgo(null)).toBe("—"); });
    it("returns 'À l'instant' for <60s", () => {
      expect(fAgo("2026-06-14T11:59:30Z")).toMatch(/instant/i);
    });
    it("returns minutes for <1h", () => {
      expect(fAgo("2026-06-14T11:45:00Z")).toBe("15min");
    });
    it("returns hours for <1d", () => {
      expect(fAgo("2026-06-14T05:00:00Z")).toBe("7h");
    });
    it("returns days for <1w", () => {
      expect(fAgo("2026-06-12T12:00:00Z")).toBe("2j");
    });
    it("returns formatted date for >=1w", () => {
      expect(fAgo("2026-05-01T00:00:00Z")).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    });
  });
});
