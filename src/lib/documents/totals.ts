/**
 * Amount calculations for quotes and invoices, shared by the form (live preview),
 * the server action (what is stored) and the PDF. Works in integer centimes.
 *
 * Swiss conventions:
 * - unit prices are entered excluding VAT (HT);
 * - VAT is computed per rate on the sum of the lines at that rate, rounded to the centime;
 * - the amount due is rounded to 5 centimes (smallest coin), the difference is shown as "Arrondi".
 * A company that is not registered for VAT must not show any VAT: every rate is then 0.
 */

export type LineInput = { quantity: number; unit_price: number; tax_rate: number };

export type VatGroup = { rate: number; base: number; amount: number };

export type Totals = {
  lines: number[];
  subtotal: number;
  vat: VatGroup[];
  tax_total: number;
  rounding: number;
  total: number;
};

/** Current Swiss VAT rates (since 01.01.2024). Shown as choices; any rate can be entered. */
export const SWISS_VAT_RATES = [
  { rate: 8.1, label: "8.1 % (normal)" },
  { rate: 2.6, label: "2.6 % (réduit)" },
  { rate: 3.8, label: "3.8 % (hébergement)" },
  { rate: 0, label: "0 % (exclu / exonéré)" },
];

const cents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

export function lineTotal(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  // quantity has up to 3 decimals, price 2: compute in thousandths of centimes to avoid float drift.
  return fromCents(Math.round((Math.round(quantity * 1000) * Math.round(unitPrice * 100)) / 1000));
}

export function computeTotals(items: LineInput[], vatRegistered: boolean): Totals {
  const lines = items.map((i) => lineTotal(i.quantity, i.unit_price));
  const subtotalC = lines.reduce((s, l) => s + cents(l), 0);

  const byRate = new Map<number, number>();
  if (vatRegistered) {
    items.forEach((i, k) => {
      const rate = Number.isFinite(i.tax_rate) ? i.tax_rate : 0;
      byRate.set(rate, (byRate.get(rate) ?? 0) + cents(lines[k]));
    });
  }
  const vat: VatGroup[] = [...byRate.entries()]
    .filter(([rate]) => rate > 0)
    .sort(([a], [b]) => b - a)
    .map(([rate, baseC]) => ({ rate, base: fromCents(baseC), amount: fromCents(Math.round((baseC * rate) / 100)) }));
  const taxC = vat.reduce((s, g) => s + cents(g.amount), 0);

  const grossC = subtotalC + taxC;
  const totalC = Math.round(grossC / 5) * 5;
  return {
    lines,
    subtotal: fromCents(subtotalC),
    vat,
    tax_total: fromCents(taxC),
    rounding: fromCents(totalC - grossC),
    total: fromCents(totalC),
  };
}

/** "1.5" / "1,5" / "1'250.00" -> number, or NaN. */
export function parseAmount(s: string | number | null | undefined): number {
  if (typeof s === "number") return s;
  if (s == null) return NaN;
  const clean = String(s).trim().replace(/['’\s]/g, "").replace(",", ".");
  if (clean === "") return NaN;
  return /^-?\d*\.?\d+$/.test(clean) ? Number(clean) : NaN;
}
