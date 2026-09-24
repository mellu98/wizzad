"use client";
import { useEffect, useState, useCallback } from "react";
import { leggiJson } from "@/lib/leggi-json";

/**
 * Gli ambienti: come si gira questa serie.
 *
 * Un'ad non si scolla perché cambia la faccia — quella la tengono le foto
 * dell'avatar — si scolla perché nella clip 7 la camicia è di un altro azzurro,
 * la luce viene dall'altra parte e l'inquadratura è più stretta. Sono quattro
 * cose che il modello reinventa a ogni generazione se nessuno gliele ridice,
 * perché fra una chiamata e l'altra non ricorda niente.
 *
 * Qui si salvano insieme una volta sola. Poi si sceglie l'ambiente sul
 * progetto e vale per tutte le scene.
 *
 * L'anteprima in fondo è il testo VERO che finirà nel prompt: si legge prima
 * di pagare una generazione, non dopo.
 */

export type Ambiente = {
  id: number; name: string;
  luogo_id: number | null; avatar_id: number | null;
  outfit: string | null; luce: string | null; inquadratura: string | null;
  reference_urls: string[];
  anteprima?: string;
  studio_luoghi?: { name: string } | null;
};

type Props = {
  /** l'ambiente attualmente scelto da chi ha aperto il pannello */
  attivo: number | null;
  /** true se il progetto ha un SET: in quel caso il fotogramma vince e l'ambiente tace */
  conSet?: boolean;
  luoghi: { id: number; name: string }[];
  onScegli: (id: number | null) => void;
  onChiudi: () => void;
};

const VUOTO = { name: "", luogo_id: "", outfit: "", luce: "", inquadratura: "", reference_urls: "" };

export default function AmbienteStudio({ attivo, conSet, luoghi, onScegli, onChiudi }: Props) {
  const [lista, setLista] = useState<Ambiente[]>([]);
  const [caricando, setCaricando] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  const [modifica, setModifica] = useState<number | null>(null);
  const [form, setForm] = useState({ ...VUOTO });
  const [salvando, setSalvando] = useState(false);

  const carica = useCallback(async () => {
    setCaricando(true);
    try {
      const r = await fetch("/api/studio/ambienti");
      const j = await leggiJson(r);
      if (j.ok) setLista((j.ambienti as Ambiente[]) ?? []);
      else setErrore(j.error ?? "Non sono riuscito a leggere gli ambienti");
    } catch {
      setErrore("Non sono riuscito a leggere gli ambienti");
    }
    setCaricando(false);
  }, []);
  useEffect(() => { void carica(); }, [carica]);

  function apri(a: Ambiente | null) {
    setErrore(null);
    if (!a) { setModifica(0); setForm({ ...VUOTO }); return; }
    setModifica(a.id);
    setForm({
      name: a.name, luogo_id: a.luogo_id ? String(a.luogo_id) : "",
      outfit: a.outfit ?? "", luce: a.luce ?? "", inquadratura: a.inquadratura ?? "",
      reference_urls: (a.reference_urls ?? []).join("\n"),
    });
  }

  async function salva() {
    if (!form.name.trim()) { setErrore("Serve un nome: è così che lo riconoscerai fra dieci."); return; }
    setSalvando(true); setErrore(null);
    try {
      const r = await fetch("/api/studio/ambienti", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          azione: modifica ? "aggiorna" : "crea",
          id: modifica || undefined,
          name: form.name,
          luogo_id: form.luogo_id ? Number(form.luogo_id) : null,
          outfit: form.outfit, luce: form.luce, inquadratura: form.inquadratura,
          reference_urls: form.reference_urls.split("\n").map((s) => s.trim()).filter(Boolean),
        }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErrore(j.error ?? "Non è stato salvato"); setSalvando(false); return; }
      setModifica(null); setForm({ ...VUOTO });
      await carica();
    } catch { setErrore("Non è stato salvato"); }
    setSalvando(false);
  }

  async function elimina(id: number) {
    // Le scene che lo usavano restano: l'ambiente si sgancia, l'ad non sparisce.
    if (!confirm("Elimino questo ambiente? Le scene che lo usano restano, senza ambiente.")) return;
    await fetch("/api/studio/ambienti", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id }),
    });
    if (attivo === id) onScegli(null);
    await carica();
  }

  return (
    <div className="amb-velo" onClick={onChiudi}>
      <div className="amb" onClick={(e) => e.stopPropagation()}>
        <div className="amb-testa">
          <div>
            <b>Come si gira questa serie</b>
            <p>Vestiti, luogo, luce e inquadratura salvati insieme. Sono le quattro cose
              che cambiano fra una clip e l&apos;altra se nessuno le ridichiara ogni volta.</p>
          </div>
          <button type="button" onClick={onChiudi} aria-label="Chiudi">✕</button>
        </div>

        {conSet && (
          <div className="amb-avviso">
            Questo progetto ha un <b>set</b>: un fotogramma che fissa già vestiti, luogo,
            luce e camera. Finché c&apos;è, l&apos;ambiente resta zitto — una foto è una prova,
            una descrizione è un&apos;intenzione, e due sorgenti che si contraddicono le sceglie il modello.
            Togli il set per far parlare l&apos;ambiente.
          </div>
        )}
        {errore && <div className="amb-err">{errore}</div>}

        {modifica === null ? (
          <>
            <div className="amb-lista">
              <button type="button" className={`amb-riga ${attivo === null ? "on" : ""}`}
                onClick={() => { onScegli(null); onChiudi(); }}>
                <span className="amb-nome">Nessun ambiente</span>
                <span className="amb-sotto">ogni scena si arrangia da sola</span>
              </button>
              {caricando && <p className="amb-vuoto">Sto leggendo…</p>}
              {!caricando && lista.length === 0 && (
                <p className="amb-vuoto">Non ce n&apos;è ancora nessuno. Il primo si crea qui sotto.</p>
              )}
              {lista.map((a) => (
                <div key={a.id} className={`amb-riga ${attivo === a.id ? "on" : ""}`}>
                  <button type="button" className="amb-scegli" onClick={() => { onScegli(a.id); onChiudi(); }}>
                    <span className="amb-nome">{a.name}</span>
                    <span className="amb-sotto">
                      {[a.studio_luoghi?.name, a.outfit, a.luce, a.inquadratura].filter(Boolean).join(" · ") || "ancora vuoto"}
                    </span>
                    {a.reference_urls?.length > 0 && (
                      <span className="amb-foto">
                        {a.reference_urls.slice(0, 4).map((u) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={u} src={u} alt="" />
                        ))}
                      </span>
                    )}
                  </button>
                  <span className="amb-azioni">
                    <button type="button" onClick={() => apri(a)} title="Modifica">✎</button>
                    <button type="button" onClick={() => void elimina(a.id)} title="Elimina">🗑</button>
                  </span>
                </div>
              ))}
            </div>
            <button type="button" className="amb-nuovo" onClick={() => apri(null)}>+ Nuovo ambiente</button>
          </>
        ) : (
          <div className="amb-form">
            <label>
              <span>Nome</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Studio di casa, maglione nero" />
            </label>
            <label>
              <span>Luogo</span>
              <select value={form.luogo_id} onChange={(e) => setForm({ ...form, luogo_id: e.target.value })}>
                <option value="">nessuno</option>
                {luoghi.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <em>Le sue foto entrano nella generazione: il posto si copia, non si descrive.</em>
            </label>
            <label>
              <span>Vestiti</span>
              <input value={form.outfit} onChange={(e) => setForm({ ...form, outfit: e.target.value })}
                placeholder="maglione nero girocollo, jeans scuri" />
              <em>Capi, colori e vestibilità: identici in ogni inquadratura.</em>
            </label>
            <label>
              <span>Luce</span>
              <input value={form.luce} onChange={(e) => setForm({ ...form, luce: e.target.value })}
                placeholder="luce morbida da sinistra, finestra fuori campo" />
              <em>Direzione, intensità e temperatura. È la cosa che si nota per prima quando cambia.</em>
            </label>
            <label>
              <span>Inquadratura</span>
              <input value={form.inquadratura} onChange={(e) => setForm({ ...form, inquadratura: e.target.value })}
                placeholder="35mm, mezzo busto, camera all'altezza degli occhi" />
              <em>Obiettivo e posizione della camera: fra due clip cambia l&apos;azione, non il punto di vista.</em>
            </label>
            <label>
              <span>Foto dei vestiti</span>
              <textarea rows={3} value={form.reference_urls}
                onChange={(e) => setForm({ ...form, reference_urls: e.target.value })}
                placeholder="un URL per riga" />
              <em>Un URL per riga, al massimo sei. Una foto vale più di una descrizione: il modello la copia.</em>
            </label>
            <div className="amb-piede">
              <button type="button" onClick={() => { setModifica(null); setErrore(null); }}>Annulla</button>
              <button type="button" className="amb-ok" onClick={() => void salva()} disabled={salvando}>
                {salvando ? "Salvo…" : "Salva"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
