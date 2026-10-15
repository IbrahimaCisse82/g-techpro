export interface CreditLine { description: string; quantity: number; unit: string; unit_price: number; }

/** Totaux d'un avoir (montants négatifs) pour les lignes/quantités choisies, bornées à la facture d'origine. */
export function computeCreditTotals(
  lines: CreditLine[],
  qtys: number[],
  taxRate: number,
): { lines: CreditLine[]; subtotal: number; tax: number; total: number } {
  const picked = lines
    .map((l, i) => ({ ...l, quantity: Math.min(Math.max(Number(qtys[i]) || 0, 0), Number(l.quantity)) }))
    .filter(l => l.quantity > 0);
  const subtotal = picked.reduce((s, l) => s + Math.round(l.quantity * l.unit_price), 0);
  const tax = Math.round(subtotal * Number(taxRate || 0) / 100);
  return {
    lines: picked.map(l => ({ ...l, unit_price: -l.unit_price })),
    subtotal: -subtotal,
    tax: -tax,
    total: -(subtotal + tax),
  };
}
