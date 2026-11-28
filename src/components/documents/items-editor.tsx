"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { computeTotals, parseAmount, SWISS_VAT_RATES } from "@/lib/documents/totals";
import { formatCHF, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DocumentItem, ItemKind } from "@/lib/types";

type Row = { key: number; kind: ItemKind; description: string; quantity: string; unit: string; unit_price: string; tax_rate: string };
let seq = 0;

export type EditorItem = Pick<DocumentItem, "kind" | "description" | "quantity" | "unit" | "unit_price" | "tax_rate">;

const toRow = (i: Partial<EditorItem> | undefined, defaultRate: number): Row => ({
  key: ++seq,
  kind: i?.kind ?? "service",
  description: i?.description ?? "",
  quantity: i?.quantity == null ? "1" : String(i.quantity),
  unit: i?.unit ?? "",
  unit_price: i?.unit_price == null ? "" : String(i.unit_price),
  tax_rate: String(i?.tax_rate ?? defaultRate),
});

const KIND_PRESETS: { kind: ItemKind; label: string; unit: string }[] = [
  { kind: "labour", label: "Main-d'œuvre", unit: "h" },
  { kind: "material", label: "Matériel", unit: "pce" },
  { kind: "service", label: "Forfait / prestation", unit: "" },
];

export function ItemsEditor({
  initial, vatRegistered, defaultRate, hourlyRate, error,
}: { initial: EditorItem[]; vatRegistered: boolean; defaultRate: number; hourlyRate: number | null; error?: string[] }) {
  const [rows, setRows] = useState<Row[]>(() => (initial.length ? initial.map((i) => toRow(i, defaultRate)) : [toRow(undefined, defaultRate)]));
  const update = (key: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const move = (idx: number, dir: -1 | 1) =>
    setRows((r) => {
      const j = idx + dir;
      if (j < 0 || j >= r.length) return r;
      const copy = [...r];
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });

  const rateOptions = useMemo(() => {
    const list = [...SWISS_VAT_RATES];
    if (!list.some((o) => o.rate === defaultRate)) list.unshift({ rate: defaultRate, label: `${defaultRate} %` });
    for (const r of rows) {
      const n = parseAmount(r.tax_rate);
      if (Number.isFinite(n) && !list.some((o) => o.rate === n)) list.push({ rate: n, label: `${n} %` });
    }
    return list;
  }, [defaultRate, rows]);

  const numeric = rows.map((r) => ({
    quantity: r.quantity.trim() === "" ? 1 : parseAmount(r.quantity),
    unit_price: r.unit_price.trim() === "" ? 0 : parseAmount(r.unit_price),
    tax_rate: parseAmount(r.tax_rate),
  }));
  const valid = numeric.map((n) => ({
    quantity: Number.isFinite(n.quantity) ? n.quantity : 0,
    unit_price: Number.isFinite(n.unit_price) ? n.unit_price : 0,
    tax_rate: Number.isFinite(n.tax_rate) ? n.tax_rate : 0,
  }));
  const totals = computeTotals(valid, vatRegistered);
  const json = JSON.stringify(rows.map(({ kind, description, quantity, unit, unit_price, tax_rate }) => ({ kind, description, quantity, unit, unit_price, tax_rate })));

  function add(kind: ItemKind, unit: string) {
    setRows((r) => [
      ...r,
      { ...toRow(undefined, defaultRate), kind, unit, unit_price: kind === "labour" && hourlyRate ? String(hourlyRate) : "" },
    ]);
  }

  const cols = vatRegistered
    ? "sm:grid-cols-[1fr_4.5rem_4.5rem_6.5rem_7.5rem_6.5rem_6.5rem]"
    : "sm:grid-cols-[1fr_4.5rem_4.5rem_6.5rem_6.5rem_6.5rem]";

  return (
    <div className="grid gap-3">
      <input type="hidden" name="items_json" value={json} />
      <div className={cn("hidden gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid", cols)}>
        <span>Désignation</span><span>Qté</span><span>Unité</span><span>Prix unit. HT</span>
        {vatRegistered && <span>TVA</span>}
        <span className="text-right">Montant HT</span><span />
      </div>
      {rows.map((row, idx) => {
        const n = numeric[idx];
        return (
          <div key={row.key} className={cn("grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-2 sm:border-0 sm:bg-transparent sm:p-0", cols)}>
            <Input
              aria-label={`Désignation ligne ${idx + 1}`}
              placeholder={row.kind === "labour" ? "ex. Main-d'œuvre installateur" : row.kind === "material" ? "ex. Mitigeur thermostatique" : "ex. Forfait déplacement"}
              value={row.description}
              onChange={(e) => update(row.key, { description: e.target.value })}
              className="col-span-2 sm:col-span-1"
            />
            <Input aria-label="Quantité" placeholder="Qté" inputMode="decimal" value={row.quantity} aria-invalid={!Number.isFinite(n.quantity)} onChange={(e) => update(row.key, { quantity: e.target.value })} />
            <Input aria-label="Unité" placeholder="h, pce, m…" value={row.unit} onChange={(e) => update(row.key, { unit: e.target.value })} />
            <Input aria-label="Prix unitaire HT" placeholder="0.00" inputMode="decimal" value={row.unit_price} aria-invalid={!Number.isFinite(n.unit_price)} onChange={(e) => update(row.key, { unit_price: e.target.value })} />
            {vatRegistered && (
              <select
                aria-label="Taux de TVA"
                value={row.tax_rate}
                onChange={(e) => update(row.key, { tax_rate: e.target.value })}
                className="h-10 rounded-lg border border-input bg-card px-2 text-base shadow-xs md:text-sm"
              >
                {rateOptions.map((o) => <option key={o.rate} value={String(o.rate)}>{o.label}</option>)}
              </select>
            )}
            <div className="flex h-10 items-center justify-start pl-1 text-sm font-medium tabular-nums sm:justify-end sm:pl-0">{formatNumber(totals.lines[idx])}</div>
            <div className="flex items-center justify-end gap-0.5">
              <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Monter" onClick={() => move(idx, -1)} disabled={idx === 0}><ArrowUp /></Button>
              <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Descendre" onClick={() => move(idx, 1)} disabled={idx === rows.length - 1}><ArrowDown /></Button>
              <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Retirer la ligne" onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}><X /></Button>
            </div>
          </div>
        );
      })}
      {error?.[0] && <p className="text-sm text-destructive" role="alert">{error[0]}</p>}
      <div className="flex flex-wrap gap-2">
        {KIND_PRESETS.map((p) => (
          <Button key={p.kind} type="button" variant="outline" size="sm" onClick={() => add(p.kind, p.unit)}>
            <Plus /> {p.label}
          </Button>
        ))}
      </div>

      <dl className="ml-auto grid w-full max-w-xs gap-1.5 rounded-lg bg-muted/60 p-3 text-sm">
        <TotalRow label={vatRegistered ? "Sous-total HT" : "Sous-total"} value={formatCHF(totals.subtotal)} />
        {totals.vat.map((g) => <TotalRow key={g.rate} label={`TVA ${g.rate} % sur ${formatNumber(g.base)}`} value={formatCHF(g.amount)} />)}
        {totals.rounding !== 0 && <TotalRow label="Arrondi" value={formatCHF(totals.rounding)} />}
        <div className="mt-1 border-t pt-2"><TotalRow strong label={vatRegistered ? "Total TTC" : "Total"} value={formatCHF(totals.total)} /></div>
      </dl>
      {!vatRegistered && <p className="text-right text-xs text-muted-foreground">Sans TVA : activez l&apos;assujettissement dans les paramètres si votre entreprise est inscrite au registre TVA.</p>}
    </div>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "text-base font-semibold")}>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
