import { describe, it, expect } from "vitest";

// Business-rule unit tests (pure functions extracted from app logic).
// These mirror invariants enforced in the database triggers + UI.

const computeTotals = (lines: { qty: number; unit_price: number; tax_rate: number }[]) => {
  let subtotal = 0;
  let tax = 0;
  for (const l of lines) {
    const ht = l.qty * l.unit_price;
    subtotal += ht;
    tax += ht * (l.tax_rate / 100);
  }
  return { subtotal: Math.round(subtotal), tax: Math.round(tax), total: Math.round(subtotal + tax) };
};

const computeMargin = (revenue: number, expenses: number) => {
  const margin = revenue - expenses;
  const rate = revenue === 0 ? 0 : (margin / revenue) * 100;
  return { margin, rate: Math.round(rate * 100) / 100 };
};

const nextDueDate = (from: string, frequency: "mensuel" | "trimestriel" | "semestriel" | "annuel") => {
  const d = new Date(from);
  const map: Record<string, number> = { mensuel: 1, trimestriel: 3, semestriel: 6, annuel: 12 };
  d.setMonth(d.getMonth() + map[frequency]);
  return d.toISOString().slice(0, 10);
};

describe("invoice totals", () => {
  it("zero lines = zero everything", () => {
    expect(computeTotals([])).toEqual({ subtotal: 0, tax: 0, total: 0 });
  });
  it("single line with 18% VAT (XOF zone)", () => {
    expect(computeTotals([{ qty: 2, unit_price: 50000, tax_rate: 18 }]))
      .toEqual({ subtotal: 100000, tax: 18000, total: 118000 });
  });
  it("mixed VAT rates", () => {
    const r = computeTotals([
      { qty: 1, unit_price: 10000, tax_rate: 18 },
      { qty: 3, unit_price: 5000, tax_rate: 0 },
    ]);
    expect(r.subtotal).toBe(25000);
    expect(r.tax).toBe(1800);
    expect(r.total).toBe(26800);
  });
});

describe("margin", () => {
  it("computes margin and rate", () => {
    expect(computeMargin(1_000_000, 600_000)).toEqual({ margin: 400_000, rate: 40 });
  });
  it("handles zero revenue without division by zero", () => {
    expect(computeMargin(0, 50_000)).toEqual({ margin: -50_000, rate: 0 });
  });
  it("handles negative margin", () => {
    expect(computeMargin(100_000, 150_000).margin).toBe(-50_000);
  });
});

describe("contract next due date", () => {
  it("mensuel = +1 month", () => {
    expect(nextDueDate("2026-01-15", "mensuel")).toBe("2026-02-15");
  });
  it("trimestriel = +3 months", () => {
    expect(nextDueDate("2026-01-15", "trimestriel")).toBe("2026-04-15");
  });
  it("annuel = +12 months", () => {
    expect(nextDueDate("2026-01-15", "annuel")).toBe("2027-01-15");
  });
});
