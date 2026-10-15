import { describe, it, expect } from 'vitest';
import { computeCreditTotals } from './creditNote';

const lines = [
  { description: 'Pièce', quantity: 2, unit: 'u', unit_price: 10000 },
  { description: 'Main d\'oeuvre', quantity: 1, unit: 'h', unit_price: 5000 },
];

describe('avoir partiel', () => {
  it('ne crédite que les lignes choisies, TVA 18%', () => {
    const r = computeCreditTotals(lines, [1, 0], 18);
    expect(r.lines).toHaveLength(1);
    expect(r.subtotal).toBe(-10000);
    expect(r.tax).toBe(-1800);
    expect(r.total).toBe(-11800);
  });
  it('ne peut pas créditer plus que la quantité facturée', () => {
    const r = computeCreditTotals(lines, [5, 1], 0);
    expect(r.subtotal).toBe(-25000);
  });
});
