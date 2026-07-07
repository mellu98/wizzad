"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Selettore periodo con preset + calendario, in stile app.
// Controlla i parametri ?from=YYYY-MM-DD&to=YYYY-MM-DD preservando gli altri filtri.

const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const MESI_LONG = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const DOW = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];

function toISO(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fromISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function sameDay(a: string | null, b: string | null) {
  return !!a && a === b;
}

type Preset = { key: string; label: string; range: () => [string, string] | null };

function buildPresets(): Preset[] {
  const today = new Date();
  const t = toISO(today);
  const y = toISO(addDays(today, -1));
  const lastN = (n: number): [string, string] => [toISO(addDays(today, -(n - 1))), t];
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  return [
    { key: "oggi", label: "Oggi", range: () => [t, t] },
    { key: "ieri", label: "Ieri", range: () => [y, y] },
    { key: "7", label: "Ultimi 7 giorni", range: () => lastN(7) },
    { key: "14", label: "Ultimi 14 giorni", range: () => lastN(14) },
    { key: "28", label: "Ultimi 28 giorni", range: () => lastN(28) },
    { key: "30", label: "Ultimi 30 giorni", range: () => lastN(30) },
    { key: "mese", label: "Questo mese", range: () => [toISO(monthStart), t] },
    { key: "mesescorso", label: "Mese scorso", range: () => [toISO(prevMonthStart), toISO(prevMonthEnd)] },
    { key: "tutto", label: "Tutto il periodo", range: () => null },
  ];
}

function labelFor(from: string | null, to: string | null): string {
  if (!from || !to) return "Tutto il periodo";
  const presets = buildPresets();
  for (const p of presets) {
    const r = p.range();
    if (r && r[0] === from && r[1] === to) return p.label;
  }
  const f = fromISO(from);
  const tt = fromISO(to);
  if (from === to) return `${f.getDate()} ${MESI[f.getMonth()]} ${f.getFullYear()}`;
  const sameYear = f.getFullYear() === tt.getFullYear();
  const left = `${f.getDate()} ${MESI[f.getMonth()]}${sameYear ? "" : " " + f.getFullYear()}`;
  const right = `${tt.getDate()} ${MESI[tt.getMonth()]} ${tt.getFullYear()}`;
  return `${left} – ${right}`;
}

export default function DateRangePicker({
  from,
  to,
  basePath = "/ordini",
  hideAll = false,
  align = "left",
}: {
  from: string | null;
  to: string | null;
  basePath?: string;
  hideAll?: boolean;
  align?: "left" | "right";
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [selFrom, setSelFrom] = useState<string | null>(from);
  const [selTo, setSelTo] = useState<string | null>(to);
  const [view, setView] = useState<Date>(() => (from ? fromISO(from) : new Date()));
  const wrapRef = useRef<HTMLDivElement>(null);

  const presets = useMemo(
    () => buildPresets().filter((p) => !(hideAll && p.key === "tutto")),
    [hideAll]
  );

  useEffect(() => {
    setSelFrom(from);
    setSelTo(to);
  }, [from, to]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function pickDay(iso: string) {
    if (!selFrom || (selFrom && selTo)) {
      setSelFrom(iso);
      setSelTo(null);
    } else if (iso < selFrom) {
      setSelFrom(iso);
    } else {
      setSelTo(iso);
    }
  }

  function applyPreset(p: Preset) {
    const r = p.range();
    if (!r) {
      apply(null, null);
    } else {
      setSelFrom(r[0]);
      setSelTo(r[1]);
      setView(fromISO(r[0]));
      apply(r[0], r[1]);
    }
  }

  function apply(f: string | null, t: string | null) {
    const params = new URLSearchParams(sp.toString());
    if (f && t) {
      params.set("from", f);
      params.set("to", t);
    } else {
      params.delete("from");
      params.delete("to");
    }
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
    setOpen(false);
  }

  // griglia del mese in vista (lun-first)
  const grid = useMemo(() => {
    const y = view.getFullYear();
    const m = view.getMonth();
    const first = new Date(y, m, 1);
    const startOffset = (first.getDay() + 6) % 7; // lun=0
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(toISO(new Date(y, m, d)));
    return cells;
  }, [view]);

  const inRange = (iso: string) =>
    selFrom && selTo && iso > selFrom && iso < selTo;

  return (
    <div className="daterange" ref={wrapRef}>
      <button type="button" className="dr-trigger" onClick={() => setOpen((o) => !o)}>
        <span className="dr-cal">🗓</span>
        {labelFor(from, to)}
        <span className="dr-chev">▾</span>
      </button>

      {open && (
        <div className={`dr-pop ${align === "right" ? "align-right" : ""}`}>
          <div className="dr-presets">
            {presets.map((p) => {
              const r = p.range();
              const active =
                (!r && !selFrom && !selTo) ||
                (r && r[0] === selFrom && r[1] === selTo);
              return (
                <button
                  key={p.key}
                  type="button"
                  className={`dr-preset ${active ? "active" : ""}`}
                  onClick={() => applyPreset(p)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="dr-cal-wrap">
            <div className="dr-cal-head">
              <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}>‹</button>
              <span>{MESI_LONG[view.getMonth()]} {view.getFullYear()}</span>
              <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}>›</button>
            </div>
            <div className="dr-dow">
              {DOW.map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="dr-grid">
              {grid.map((iso, i) =>
                iso === null ? (
                  <span key={i} className="dr-day empty" />
                ) : (
                  <button
                    key={i}
                    type="button"
                    className={
                      "dr-day" +
                      (sameDay(iso, selFrom) ? " start" : "") +
                      (sameDay(iso, selTo) ? " end" : "") +
                      (inRange(iso) ? " inrange" : "")
                    }
                    onClick={() => pickDay(iso)}
                  >
                    {fromISO(iso).getDate()}
                  </button>
                )
              )}
            </div>

            <div className="dr-actions">
              <div className="dr-vals">
                {selFrom ?? "—"} <span>→</span> {selTo ?? "—"}
              </div>
              <button type="button" className="btn" onClick={() => setOpen(false)}>Annulla</button>
              <button
                type="button"
                className="btn primary"
                disabled={!selFrom || !selTo}
                onClick={() => apply(selFrom, selTo)}
              >
                Applica
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
