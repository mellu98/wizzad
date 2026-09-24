"use client";

/**
 * La curatela del catalogo dei modelli.
 *
 * Ogni riga è una card che i clienti vedranno. Il video di riferimento è il
 * campo che conta: senza, la card non esce — e il pannello lo dice invece di
 * lasciarlo scoprire da una vetrina vuota.
 */

import { useState } from "react";
import type { Modello } from "@/lib/studio/modelli";
import { leggiJson } from "@/lib/leggi-json";

const VUOTO = {
  tipo: "organico" as "organico" | "ads",
  nome: "", descrizione: "", video_url: "", cover_url: "",
  fonte: "", flow: "", durata_s: "", tag: "", sort: "100", attivo: false,
};

export default function ModelliCuratela({ iniziali, flows }: {
  iniziali: Modello[];
  flows: { id: string; nome: string }[];
}) {
  const [lista, setLista] = useState(iniziali);
  const [modifica, setModifica] = useState<number | null>(null);
  const [form, setForm] = useState({ ...VUOTO });
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function ricarica() {
    const r = await fetch("/api/studio/modelli?tutto=1");
    const j = await leggiJson(r);
    if (j.ok) setLista(j.modelli as Modello[]);
  }

  function apri(m: Modello | null) {
    setErrore(null);
    if (!m) { setModifica(0); setForm({ ...VUOTO }); return; }
    setModifica(m.id);
    setForm({
      tipo: m.tipo, nome: m.nome, descrizione: m.descrizione ?? "",
      video_url: m.video_url ?? "", cover_url: m.cover_url ?? "",
      fonte: m.fonte ?? "", flow: m.flow ?? "",
      durata_s: m.durata_s ? String(m.durata_s) : "",
      tag: (m.tag ?? []).join(", "), sort: String(m.sort), attivo: m.attivo,
    });
  }

  async function salva() {
    if (!form.nome.trim()) { setErrore("Serve un nome"); return; }
    setBusy(true); setErrore(null);
    const r = await fetch("/api/studio/modelli", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        azione: modifica ? "aggiorna" : "crea", id: modifica || undefined,
        ...form,
        durata_s: form.durata_s ? Number(form.durata_s) : null,
        sort: Number(form.sort) || 100,
        tag: form.tag.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    const j = await leggiJson(r);
    setBusy(false);
    if (!j.ok) { setErrore(j.error ?? "Non salvato"); return; }
    if (form.attivo && !j.pubblicata) setErrore("Salvata come bozza: senza video di riferimento non esce ai clienti.");
    setModifica(null); await ricarica();
  }

  async function elimina(id: number) {
    if (!confirm("Elimino questo modello dal catalogo?")) return;
    await fetch("/api/studio/modelli", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id }),
    });
    await ricarica();
  }

  const perTipo = (t: "organico" | "ads") => lista.filter((m) => m.tipo === t);
  const pronte = (t: "organico" | "ads") => perTipo(t).filter((m) => m.attivo && m.video_url).length;

  return (
    <>
      <div className="cur-conta">
        <span><b>{pronte("organico")}</b> organici pubblicati <em>su {perTipo("organico").length}</em></span>
        <span><b>{pronte("ads")}</b> ads pubblicati <em>su {perTipo("ads").length}</em></span>
      </div>

      {errore && <div className="mdl-err" style={{ marginBottom: 12 }}>{errore}</div>}

      {modifica === null ? (
        <>
          <div className="cur-lista">
            {lista.length === 0 && <p className="mdl-vuoto">Nessun modello. Il primo si crea qui sotto.</p>}
            {lista.map((m) => (
              <div key={m.id} className="cur-riga">
                <span className={`cur-pallino ${m.attivo && m.video_url ? "on" : ""}`}
                  title={m.attivo && m.video_url ? "Pubblicato" : m.video_url ? "Non pubblicato" : "Senza video: non può uscire"} />
                <span className="cur-tipo">{m.tipo === "ads" ? "ADS" : "ORG"}</span>
                <span className="cur-nome">{m.nome}</span>
                <span className="cur-flow">{m.flow ? flows.find((f) => f.id === m.flow)?.nome ?? m.flow : "— nessuna struttura"}</span>
                <span className="cur-sort">{m.sort}</span>
                <span className="amb-azioni">
                  <button type="button" onClick={() => apri(m)} title="Modifica">✎</button>
                  <button type="button" onClick={() => void elimina(m.id)} title="Elimina">🗑</button>
                </span>
              </div>
            ))}
          </div>
          <button type="button" className="amb-nuovo" onClick={() => apri(null)}>+ Nuovo modello</button>
        </>
      ) : (
        <div className="amb-form" style={{ maxWidth: 560 }}>
          <label><span>Tipo</span>
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as "organico" | "ads" })}>
              <option value="organico">Contenuto organico</option>
              <option value="ads">Ads</option>
            </select>
          </label>
          <label><span>Nome</span>
            <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Unboxing con obiezione in apertura" />
          </label>
          <label><span>Descrizione</span>
            <input value={form.descrizione} onChange={(e) => setForm({ ...form, descrizione: e.target.value })} placeholder="Quando conviene usarlo" />
          </label>
          <label><span>Video di riferimento</span>
            <input value={form.video_url} onChange={(e) => setForm({ ...form, video_url: e.target.value })} placeholder="https://…" />
            <em>Il campo che decide se la card esce. Competitor o girato da te.</em>
          </label>
          <label><span>Copertina</span>
            <input value={form.cover_url} onChange={(e) => setForm({ ...form, cover_url: e.target.value })} placeholder="https://… (facoltativa)" />
          </label>
          <label><span>Struttura collegata</span>
            <select value={form.flow} onChange={(e) => setForm({ ...form, flow: e.target.value })}>
              <option value="">— nessuna: il progetto nasce vuoto</option>
              {flows.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
            <em>Con una struttura collegata il progetto nasce già con le sezioni e l&apos;AI può scrivere il copy.</em>
          </label>
          <label><span>Fonte</span>
            <input value={form.fonte} onChange={(e) => setForm({ ...form, fonte: e.target.value })} placeholder="competitor · nostro · cliente X" />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <label><span>Durata (s)</span>
              <input value={form.durata_s} onChange={(e) => setForm({ ...form, durata_s: e.target.value })} inputMode="numeric" />
            </label>
            <label><span>Ordine</span>
              <input value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} inputMode="numeric" />
            </label>
            <label><span>Tag</span>
              <input value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })} placeholder="ugc, beauty" />
            </label>
          </div>
          <label className="mdl-check">
            <input type="checkbox" checked={form.attivo} onChange={(e) => setForm({ ...form, attivo: e.target.checked })} />
            <span>Pubblicato — visibile ai clienti {!form.video_url.trim() && <em style={{ color: "var(--bad)" }}>(serve il video)</em>}</span>
          </label>
          <div className="amb-piede">
            <button type="button" onClick={() => { setModifica(null); setErrore(null); }}>Annulla</button>
            <button type="button" className="amb-ok" onClick={() => void salva()} disabled={busy}>
              {busy ? "Salvo…" : "Salva"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
