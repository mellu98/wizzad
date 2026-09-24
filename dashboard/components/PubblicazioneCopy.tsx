"use client";

import { useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";

// Il copy di pubblicazione, alla fine del tavolo di consegna.
//
// È il pezzo che manca fra «l'ad è montata» e «l'ad è caricata», e quello che
// di solito si scrive peggio: si arriva stanchi, e il testo principale finisce
// per descrivere il prodotto invece di aprire l'ad che sta sotto.
//
// Il sistema qui ha un vantaggio che una persona non ha: sa esattamente cosa
// dice l'ad, battuta per battuta. Il testo principale non si inventa, si
// estrae — e questo bottone compare solo quando l'ad è davvero finita, perché
// su un copione che può ancora cambiare descriverebbe qualcosa che fra un'ora
// non c'è più.

type Rilievo = { regola: string; gravita: "ferma" | "avvisa"; variante: number | null; cosa: string };
type Variante = { testo: string; titolo: string; descrizione: string; porta: string; perche?: string | null };
type Limiti = { titolo: number; descrizione: number };

export default function PubblicazioneCopy({ progettoId }: { progettoId: number }) {
  const [pronta, setPronta] = useState<boolean | null>(null);
  const [perche, setPerche] = useState<string | null>(null);
  const [limiti, setLimiti] = useState<Limiti>({ titolo: 30, descrizione: 30 });
  const [varianti, setVarianti] = useState<Variante[] | null>(null);
  const [rilievi, setRilievi] = useState<Rilievo[]>([]);
  const [somiglianza, setSomiglianza] = useState<number | null>(null);
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiato, setCopiato] = useState<string | null>(null);

  // Lo stato non chiama nessun modello: si può chiedere a ogni apertura senza
  // spendere niente, ed è quello che decide se il bottone esiste.
  useEffect(() => {
    let vivo = true;
    fetch("/api/studio/pubblicazione", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "stato", progetto_id: progettoId }),
    }).then(leggiJson).then((j) => {
      if (!vivo || !j?.ok) return;
      setPronta(Boolean(j.pronta));
      setPerche(j.perche ?? null);
      if (j.limiti) setLimiti(j.limiti as Limiti);
    }).catch(() => {});
    return () => { vivo = false; };
  }, [progettoId]);

  async function scrivi() {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/studio/pubblicazione", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "scrivi", progetto_id: progettoId, nota: nota.trim() || undefined }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setMsg(j.error ?? "non riuscito"); return; }
      setVarianti(j.varianti as Variante[]);
      setRilievi((j.rilievi as Rilievo[]) ?? []);
      setSomiglianza(typeof j.somiglianza === "number" ? j.somiglianza : null);
      if (j.limiti) setLimiti(j.limiti as Limiti);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  function copia(chiave: string, testo: string) {
    navigator.clipboard?.writeText(testo).then(() => {
      setCopiato(chiave);
      setTimeout(() => setCopiato((c) => (c === chiave ? null : c)), 1600);
    }).catch(() => {});
  }

  // Finché l'ad non è finita non si mostra un bottone spento: si dice perché.
  if (pronta === false) {
    return (
      <div className="fin-pub">
        <h4>Testo, titolo e descrizione</h4>
        <p className="tk-muted">
          Si scrivono quando l&apos;ad è finita: il testo principale è l&apos;ingresso di questa ad, e su un
          copione che può ancora cambiare descriverebbe qualcosa che fra un&apos;ora non c&apos;è più.
          {perche ? <> <b>{perche}</b></> : null}
        </p>
      </div>
    );
  }
  if (pronta == null) return null;

  const ferme = rilievi.filter((r) => r.gravita === "ferma");

  return (
    <div className="fin-pub">
      <h4>Testo, titolo e descrizione</h4>
      <p className="tk-muted">
        Due varianti che entrano da <b>porte diverse</b>. Il modello non le inventa: legge il copione montato,
        il percorso di vendita e le parole del cliente dalla Bibbia. Due varianti che dicono la stessa cosa
        con parole girate sono uno slot sprecato, e vengono rifiutate.
      </p>

      <div className="fin-pub-bar">
        <input
          className="tk-input" value={nota} onChange={(e) => setNota(e.target.value)}
          placeholder="Indicazione (facoltativa): «tienila corta», «entra dal prezzo»…"
        />
        <button className="sb-all" type="button" onClick={scrivi} disabled={busy}>
          {busy ? "…" : varianti ? "↻ Riscrivi" : "✍ Scrivi il copy"}
        </button>
      </div>
      {msg && <p className="tk-muted">⚠ {msg}</p>}

      {varianti && (
        <>
          {somiglianza != null && (
            <p className="tk-muted">
              Le due varianti si somigliano al <b>{Math.round(somiglianza * 100)}%</b>
              {ferme.length === 0 ? " — abbastanza diverse da essere due test." : "."}
            </p>
          )}
          {rilievi.length > 0 && (
            <ul className="fin-pub-ril">
              {rilievi.map((r, i) => (
                <li key={i} className={r.gravita === "ferma" ? "ferma" : "avvisa"}>
                  <b>{r.gravita === "ferma" ? "✕" : "!"}</b>{" "}
                  {r.variante != null && <em>variante {r.variante}: </em>}
                  {r.regola}
                </li>
              ))}
            </ul>
          )}

          <div className="fin-pub-griglia">
            {varianti.map((v, i) => {
              const tOk = v.titolo.length <= limiti.titolo;
              const dOk = v.descrizione.length <= limiti.descrizione;
              return (
                <div className="fin-pub-card" key={i}>
                  <div className="fin-pub-testa">
                    <b>Variante {i + 1}</b>
                    <span className="fin-pub-porta">{v.porta}</span>
                  </div>
                  {v.perche && <p className="tk-muted">{v.perche}</p>}

                  <label>Testo principale</label>
                  <pre className="fin-pub-testo">{v.testo}</pre>
                  <button className="tk-btn" type="button" onClick={() => copia(`t${i}`, v.testo)}>
                    {copiato === `t${i}` ? "✓ copiato" : "⧉ copia il testo"}
                  </button>

                  <label>
                    Titolo <span className={tOk ? "tk-muted" : "fin-pub-fuori"}>{v.titolo.length}/{limiti.titolo}</span>
                  </label>
                  <p className="fin-pub-campo">{v.titolo}</p>
                  <button className="tk-btn" type="button" onClick={() => copia(`h${i}`, v.titolo)}>
                    {copiato === `h${i}` ? "✓ copiato" : "⧉ copia il titolo"}
                  </button>

                  <label>
                    Descrizione <span className={dOk ? "tk-muted" : "fin-pub-fuori"}>{v.descrizione.length}/{limiti.descrizione}</span>
                  </label>
                  <p className="fin-pub-campo">{v.descrizione}</p>
                  <button className="tk-btn" type="button" onClick={() => copia(`d${i}`, v.descrizione)}>
                    {copiato === `d${i}` ? "✓ copiato" : "⧉ copia la descrizione"}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
