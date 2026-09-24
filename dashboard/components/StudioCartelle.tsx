"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

// La barra delle cartelle: si crea, si rinomina, si butta. La scelta della
// Bibbia si fa alla nascita (o si attiva dopo): «del brand» condivide la
// knowledge base, «propria» ne apre una nuova solo per questa cartella —
// e l'AI dei progetti dentro leggerà solo quella.

export default function StudioCartelle() {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [bibbia, setBibbia] = useState<"brand" | "propria">("brand");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function crea() {
    if (busy || !nome.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/studio/cartelle", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", nome: nome.trim(), bibbia }),
      });
      const j = await leggiJson(r).catch(() => ({ ok: false, error: "Risposta non valida" }));
      if (j.ok) {
        setMsg(bibbia === "propria"
          ? "Cartella creata con la sua Bibbia (stessa struttura, contenuto da scrivere)."
          : "Cartella creata: usa la Bibbia del brand.");
        setNome(""); setAperto(false); router.refresh();
      } else setMsg(`Non creata: ${j.error}`);
    } finally { setBusy(false); }
  }

  return (
    <span className="crt-nuova">
      {msg && <span className="tk-muted" style={{ fontSize: 11.5, marginRight: 8 }}>{msg}</span>}
      {aperto ? (
        <span className="crt-form">
          <input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus
            placeholder="Nome (es. Prodotto B, Test angolo X)"
            onKeyDown={(e) => { if (e.key === "Enter") void crea(); if (e.key === "Escape") setAperto(false); }} />
          <select value={bibbia} onChange={(e) => setBibbia(e.target.value as "brand" | "propria")}
            title="Da dove l'AI prende la conoscenza per i progetti di questa cartella">
            <option value="brand">Bibbia del brand</option>
            <option value="propria">Bibbia propria (nuova)</option>
          </select>
          <button className="sb-all" type="button" disabled={busy || !nome.trim()} onClick={crea}>
            {busy ? "…" : "Crea"}
          </button>
          <button className="tk-btn" type="button" onClick={() => setAperto(false)}>Annulla</button>
        </span>
      ) : (
        <button className="tk-btn" type="button" onClick={() => setAperto(true)}>🗂 {t("Nuova cartella")}</button>
      )}
    </span>
  );
}

// Le azioni sulla singola cartella, nell'header del suo gruppo.
export function CartellaAzioni({ id, nome, bibbiaPropria }: { id: number; nome: string; bibbiaPropria: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/studio/cartelle", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return leggiJson(r).catch(() => ({ ok: false }));
  }

  async function rinomina() {
    const nuovo = prompt("Nuovo nome della cartella:", nome)?.trim();
    if (!nuovo || nuovo === nome) return;
    setBusy(true);
    const j = await post({ azione: "rinomina", cartella_id: id, nome: nuovo });
    if (j.ok) router.refresh();
    setBusy(false);
  }

  async function attivaBibbia() {
    if (!confirm(`Creo la Bibbia propria di «${nome}»? Stessa struttura del brand, contenuto vuoto da scrivere. Da quel momento l'AI dei progetti qui dentro leggerà SOLO quella.`)) return;
    setBusy(true);
    const j = await post({ azione: "bibbia_propria", cartella_id: id });
    if (j.ok) router.refresh();
    setBusy(false);
  }

  async function elimina() {
    if (!confirm(`Eliminare la cartella «${nome}»? I progetti NON si toccano (tornano senza cartella); la sua Bibbia propria, se c'è, se ne va con lei.`)) return;
    setBusy(true);
    const j = await post({ azione: "elimina", cartella_id: id });
    if (j.ok) router.refresh();
    setBusy(false);
  }

  return (
    <span className="crt-azioni">
      {bibbiaPropria
        ? <a className="lib-da" href={`/bibbia/00-brand-core?cartella=${id}`}>❖ Bibbia della cartella</a>
        : <button className="crt-mini" type="button" disabled={busy} onClick={attivaBibbia}
            title="Apri una Bibbia solo per questa cartella: l'AI dei suoi progetti leggerà quella">
            ❖ Apri una Bibbia sua
          </button>}
      <button className="crt-mini" type="button" disabled={busy} onClick={rinomina} title="Rinomina">✎</button>
      <button className="crt-mini" type="button" disabled={busy} onClick={elimina} title="Elimina la cartella (i progetti restano)">🗑</button>
    </span>
  );
}
