"use client";

// Esecutore di un Tool: compila il brief, lancia, mostra l'output.
// Stessa logica per tutti i tool: i campi arrivano dal registry (solo dati).

import { useState } from "react";
import Markdown from "@/components/Markdown";
import type { ToolSpec } from "@/lib/tools/registry";

type Result = { output: string; model?: string; usedWeb?: boolean; costEur?: number; runId: number | null };

export default function ToolRunner({ spec }: { spec: ToolSpec }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [filling, setFilling] = useState(false);
  const [fillNote, setFillNote] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  // Il deposito in Bibbia: e' il passo che rende la sequenza di lancio una
  // cosa che si ACCUMULA. Senza, ogni tool leggeva la Bibbia e non ci
  // scriveva mai — quindi la ricerca non si sommava, si rifaceva.
  const [dep, setDep] = useState<"no" | "vai" | "fatto" | "proposta">("no");
  const [depNota, setDepNota] = useState<string | null>(null);

  const set = (name: string, v: string) => setValues((s) => ({ ...s, [name]: v }));

  async function deposita() {
    if (!result?.runId || dep === "vai") return;
    setDep("vai"); setDepNota(null);
    try {
      const r = await fetch("/api/tools/deposita", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: result.runId }),
      });
      const j = await r.json();
      if (!j.ok) { setDep("no"); setDepNota(j.error); return; }
      setDep(j.modo === "proposta" ? "proposta" : "fatto");
      setDepNota(j.modo === "proposta"
        ? "La sezione è bloccata, quindi è diventata una proposta: la approvi dal Centro Approvazioni."
        : j.backup
          ? "Scritta. Il contenuto che c'era prima è nello storico della sezione: si torna indietro quando serve."
          : "Scritta. La sezione era vuota.");
    } catch (e) {
      setDep("no");
      setDepNota(e instanceof Error ? e.message : String(e));
    }
  }
  const missing = spec.fields.filter((f) => f.required && !f.materiale && !(values[f.name] ?? "").trim());
  // Il bottone non si spegne per un campo vuoto: quello che manca si prende
  // dal brand, e quello che il brand non ha lo deduce il modello dichiarando
  // cosa ha dedotto (regola `SEMPRE_CONSEGNA` nell'executor). Un modulo che si
  // rifiuta di partire è il primo posto in cui uno strumento smette di essere
  // usato.
  //
  // L'unica cosa che serve davvero è il MATERIALE — l'ad da smontare, le
  // recensioni, i numeri — perché lì non c'è niente da dedurre: senza, il
  // tool inventerebbe la cosa su cui lavorare.
  const senzaMateriale = spec.fields.filter((f) => f.materiale && !(values[f.name] ?? "").trim());
  const canRun = !busy && !filling && senzaMateriale.length === 0;

  /**
   * Compila il brief partendo dal brand attivo (Bibbia).
   *
   * Restituisce i valori invece di limitarsi a scriverli nello stato: `run()`
   * la chiama al volo sui campi rimasti vuoti, e lo stato di React non è
   * ancora aggiornato quando la richiesta parte.
   */
  async function autofill(soloVuoti = false): Promise<Record<string, string>> {
    setFilling(true); setError(null); setFillNote(null);
    try {
      const r = await fetch("/api/tools/autofill", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: spec.category, tool: spec.id }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Compilazione fallita");
      const dal = (j.values ?? {}) as Record<string, string>;
      // Riempiendo i soli buchi non si tocca quello che hai scritto tu: il
      // tuo testo vince sempre su quello dedotto dalla Bibbia.
      const uniti: Record<string, string> = { ...values };
      for (const [k, v] of Object.entries(dal)) {
        if (!soloVuoti || !(uniti[k] ?? "").trim()) uniti[k] = v;
      }
      setValues(uniti);
      setFillNote(j.bibbiaUsed === 0
        ? "La Bibbia del brand è vuota: ho proposto valori di partenza da correggere."
        : (j.note as string | null) ?? "Brief compilato dalla Bibbia del brand.");
      return uniti;
    } catch (e) {
      // Nemmeno questo è un blocco: se la compilazione non riesce si parte
      // con quello che c'è, e il modello deduce il resto.
      setFillNote(`Non sono riuscito a leggere il brand (${e instanceof Error ? e.message : String(e)}): parto con quello che hai scritto.`);
      return values;
    } finally { setFilling(false); }
  }

  // Se la connessione cade durante una generazione lunga il lavoro continua
  // lato server: lo ripeschiamo da tool_runs invece di perderlo.
  async function recover(ref: string): Promise<boolean> {
    setRecovering(true);
    try {
      for (let i = 0; i < 40; i += 1) {
        await new Promise((res) => setTimeout(res, 4000));
        try {
          const r = await fetch(`/api/tools/result?ref=${encodeURIComponent(ref)}`);
          const j = await r.json();
          if (!j.ok) continue;
          if (j.status === "done" && j.output) {
            setResult({ output: j.output, model: j.model, usedWeb: j.usedWeb, costEur: j.costEur, runId: j.runId });
            return true;
          }
          if (j.status === "error") { setError(j.error ?? "Generazione fallita."); return true; }
        } catch { /* riprovo al giro dopo */ }
      }
      return false;
    } finally { setRecovering(false); }
  }

  async function run() {
    if (!canRun) return;
    // Manca qualcosa? Non si dice «compila»: si va a prenderlo. Il gesto
    // resta UNO — premi e parte — e cosa è stato preso dal brand si legge
    // nei campi, che restano correggibili prima del giro dopo.
    let usati = values;
    if (missing.length > 0) {
      usati = await autofill(true);
      const vuoti = spec.fields.filter((f) => f.required && !(usati[f.name] ?? "").trim());
      setFillNote(vuoti.length === 0
        ? `Ho preso dal brand: ${missing.map((f) => f.label.toLowerCase()).join(", ")}.`
        : `Nel brand non c'era tutto: ${vuoti.map((f) => f.label.toLowerCase()).join(", ")} li deduco dal materiale e te lo dico in fondo.`);
    }
    const ref = `${spec.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setBusy(true); setError(null); setResult(null);
    try {
      const r = await fetch("/api/tools/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: spec.category, tool: spec.id, values: usati, client_ref: ref }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore sconosciuto");
      setResult({ output: j.output, model: j.model, usedWeb: j.usedWeb, costEur: j.costEur, runId: j.runId });
    } catch (e) {
      // "Failed to fetch" = connessione caduta: il lavoro puo essere ancora vivo.
      const msg = e instanceof Error ? e.message : String(e);
      const networkDrop = /failed to fetch|load failed|networkerror|terminated/i.test(msg);
      if (networkDrop) {
        const got = await recover(ref);
        if (!got) setError("La generazione ha superato il tempo massimo. Riprova con un brief piu corto.");
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard non disponibile */ }
  }

  return (
    <div className="tr">
      <section className="tr-brief">
        <div className="tr-brief-head">
          <span>/ BRIEF</span>
          {/* Il bottone riempie TUTTO dal brand (anche sopra quello che hai
              scritto): è il gesto di chi vuole ripartire dalla Bibbia. Il
              riempimento dei soli buchi lo fa «Genera» da solo. */}
          <button className="tr-fill" onClick={() => void autofill(false)} disabled={filling || busy}>
            {filling ? "Compilo dal brand…" : "✦ Compila dal brand"}
          </button>
        </div>
        {fillNote && <div className="tr-fill-note">{fillNote}</div>}

        {spec.fields.map((f) => {
          const v = values[f.name] ?? "";
          return (
            <div className="tr-field" key={f.name}>
              <label className="tr-label" htmlFor={`f-${f.name}`}>
                {f.label} {f.required && <span className="tr-req">*</span>}
              </label>

              {f.type === "textarea" && (
                <>
                  <textarea id={`f-${f.name}`} className="tr-input tr-area" value={v} maxLength={f.max}
                    placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                  {f.max && <div className="tr-count">{v.length} / {f.max}</div>}
                </>
              )}

              {f.type === "text" && (
                <>
                  <input id={`f-${f.name}`} className="tr-input" value={v} maxLength={f.max}
                    placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                  {f.max && <div className="tr-count">{v.length} / {f.max}</div>}
                </>
              )}

              {f.type === "number" && (
                <input id={`f-${f.name}`} className="tr-input" type="number" value={v}
                  placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
              )}

              {f.type === "chips" && (
                <div className="tr-chips">
                  {(f.options ?? []).map((opt) => (
                    <button type="button" key={opt}
                      className={`tr-chip ${v === opt ? "on" : ""}`}
                      onClick={() => set(f.name, v === opt ? "" : opt)}>
                      {opt}
                    </button>
                  ))}
                </div>
              )}

              {f.hint && <div className="tr-hint">{f.hint}</div>}
            </div>
          );
        })}

        <div className="tr-actions">
          <button className="tr-run" disabled={!canRun} onClick={run}>
            {busy ? "Sto lavorando…" : filling ? "Leggo il brand…" : spec.kind === "analysis" ? "Analizza" : "Genera"}
          </button>
          {senzaMateriale.length > 0 ? (
            <div className="tr-missing">Incolla «{senzaMateriale[0].label}»: è il materiale su cui lavoro</div>
          ) : missing.length > 0 && !busy ? (
            <div className="tr-missing">
              {missing.length === 1 ? `«${missing[0].label}» è vuoto` : `${missing.length} campi vuoti`}: li prendo dal brand e parto
            </div>
          ) : null}
        </div>
      </section>

      {busy && (
        <section className="tr-out tr-loading">
          <div className="tr-spin" />
          <div>
            <strong>{spec.name}</strong> sta lavorando sul tuo brief.
            <div className="tr-loading-sub">
              {recovering
                ? "La risposta sta arrivando: recupero il risultato…"
                : spec.useWeb ? "Sto cercando e verificando sul web…" : "Circa " + spec.minutes + " minuti."}
            </div>
          </div>
        </section>
      )}

      {error && (
        <section className="tr-out tr-error">
          <strong>Non è andata.</strong> {error}
        </section>
      )}

      {result && (
        <section className="tr-out">
          <div className="tr-out-head">
            <span className="tr-out-title">/ RISULTATO</span>
            <span className="tr-out-meta">
              {result.model}
              {result.usedWeb && <span className="tr-web">· web</span>}
              {typeof result.costEur === "number" && <span>· € {result.costEur.toFixed(4)}</span>}
            </span>
            <button className="tr-copy" onClick={copy}>{copied ? "copiato ✓" : "copia"}</button>
          </div>

          {/* Il deposito lo offrono solo i tool che producono CONOSCENZA di
              brand. Uno script o una pagina sono materiale, non verità del
              brand: metterli in Bibbia sporcherebbe la fonte da cui leggono
              tutti gli altri. */}
          {spec.deposita && result.runId && (
            <div className="tr-dep">
              <span>
                Questo risultato appartiene alla Bibbia → <b>{spec.deposita.titolo}</b>.
                Depositarlo è ciò che fa leggere i tool successivi dentro questa ricerca invece di rifarla.
              </span>
              <button className="tr-dep-b" onClick={() => void deposita()}
                disabled={dep === "vai" || dep === "fatto" || dep === "proposta"}>
                {dep === "vai" ? "…" : dep === "fatto" ? "in Bibbia ✓" : dep === "proposta" ? "proposta depositata ✓" : "Salva nella Bibbia"}
              </button>
            </div>
          )}
          {depNota && <p className="tr-dep-n">{depNota}</p>}

          <Markdown className="tr-md">{result.output}</Markdown>
        </section>
      )}
    </div>
  );
}
