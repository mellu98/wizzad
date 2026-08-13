"use client";

// Le azioni sul mercato: chiudere una lezione, registrare una rilevazione,
// aggiungere un soggetto nuovo.
//
// Sono tre moduli piccoli e non una console: la ricerca la fa una persona
// leggendo, qui si scrive solo il risultato. Ogni scrittura passa dalla rotta
// server, che rilegge prima di rispondere.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Lezione = {
  id: number; titolo: string; evidenza: string; decisione: string | null;
  stato: string; competitor_id: number | null;
};
type Voce = { id: number; nome: string; slug: string };

const STATI: Record<string, string> = { aperta: "aperta", applicata: "applicata", scartata: "scartata" };

export default function MercatoAzioni({
  competitors, lezioni, snapshotOggi,
}: { competitors: Voce[]; lezioni: Lezione[]; snapshotOggi: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [apri, setApri] = useState<"nessuno" | "rilevazione" | "competitor" | "lezione">("nessuno");

  async function invia(corpo: Record<string, unknown>, chiave: string) {
    setBusy(chiave); setErrore(null);
    try {
      const r = await fetch("/api/mercato", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Scrittura non riuscita"); return false; }
      router.refresh();
      return true;
    } catch (e) {
      setErrore((e as Error).message); return false;
    } finally { setBusy(null); }
  }

  const campi = (form: HTMLFormElement) =>
    Object.fromEntries(new FormData(form).entries()) as Record<string, string>;

  return (
    <div className="mk-azioni">
      {errore && <div className="mk-errore">{errore}</div>}

      <div className="mk-lezioni">
        {lezioni.map((l) => (
          <article className={`mk-lezione ${l.stato}`} key={l.id}>
            <header>
              <b>{l.titolo}</b>
              <span className={`mk-stato ${l.stato}`}>{STATI[l.stato] ?? l.stato}</span>
            </header>
            <p className="mk-evidenza"><em>Evidenza.</em> {l.evidenza}</p>
            {l.decisione && <p className="mk-decisione"><em>Decisione.</em> {l.decisione}</p>}
            <footer>
              {["aperta", "applicata", "scartata"].filter((s) => s !== l.stato).map((s) => (
                <button key={s} type="button" disabled={busy === `l${l.id}`}
                  onClick={() => invia({ azione: "lezione_stato", id: l.id, stato: s }, `l${l.id}`)}>
                  segna {s}
                </button>
              ))}
            </footer>
          </article>
        ))}
        {!lezioni.length && <p className="tk-muted">Nessuna lezione registrata.</p>}
      </div>

      <div className="mk-bottoni">
        <button type="button" onClick={() => setApri(apri === "rilevazione" ? "nessuno" : "rilevazione")}>
          + Rilevazione {snapshotOggi > 0 && <span className="tk-muted">({snapshotOggi} oggi)</span>}
        </button>
        <button type="button" onClick={() => setApri(apri === "lezione" ? "nessuno" : "lezione")}>
          + Lezione
        </button>
        <button type="button" onClick={() => setApri(apri === "competitor" ? "nessuno" : "competitor")}>
          + Concorrente
        </button>
      </div>

      {apri === "rilevazione" && (
        <form className="mk-form" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          if (await invia({ azione: "rilevazione", ...campi(f) }, "ril")) { f.reset(); setApri("nessuno"); }
        }}>
          <p className="mk-form-tit">
            Una rilevazione è un prezzo con una data e una fonte. Aggiorna anche la scheda:
            la tabella e lo storico non devono divergere.
          </p>
          <div className="mk-riga-campi">
            <label><span>Chi</span>
              <select name="competitor_id" required defaultValue="">
                <option value="" disabled>scegli…</option>
                {competitors.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </label>
            <label><span>Data</span><input name="rilevato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
            <label><span>Prezzo da</span><input name="prezzo_da" type="number" step="1" placeholder="99" /></label>
            <label><span>Prezzo a</span><input name="prezzo_a" type="number" step="1" placeholder="249" /></label>
            <label><span>Valuta</span>
              <select name="valuta" defaultValue="USD"><option>USD</option><option>EUR</option></select>
            </label>
            <label><span>Membri</span><input name="membri" type="number" step="1" placeholder="1100" /></label>
          </div>
          <label><span>Nota</span><input name="nota" placeholder="cosa hai visto, e dove" /></label>
          <label><span>Fonte</span><input name="fonte_url" type="url" placeholder="https://…" /></label>
          <button className="lp2-cta" type="submit" disabled={busy === "ril"}>
            {busy === "ril" ? "Salvo…" : "Registra"}
          </button>
        </form>
      )}

      {apri === "lezione" && (
        <form className="mk-form" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          if (await invia({ azione: "lezione_salva", ...campi(f) }, "lez")) { f.reset(); setApri("nessuno"); }
        }}>
          <p className="mk-form-tit">
            Una lezione senza decisione resta lettura. Scrivi cosa hai visto e cosa cambia
            di conseguenza.
          </p>
          <label><span>Titolo</span><input name="titolo" required placeholder="Il prezzo d'ingresso è salito" /></label>
          <label><span>Evidenza</span><textarea name="evidenza" required rows={2} placeholder="il fatto osservato, con la fonte" /></label>
          <label><span>Decisione</span><textarea name="decisione" rows={2} placeholder="cosa facciamo di conseguenza" /></label>
          <label><span>Legata a</span>
            <select name="competitor_id" defaultValue="">
              <option value="">nessuno in particolare</option>
              {competitors.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <button className="lp2-cta" type="submit" disabled={busy === "lez"}>
            {busy === "lez" ? "Salvo…" : "Aggiungi"}
          </button>
        </form>
      )}

      {apri === "competitor" && (
        <form className="mk-form" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          if (await invia({ azione: "competitor_salva", ...campi(f) }, "comp")) { f.reset(); setApri("nessuno"); }
        }}>
          <p className="mk-form-tit">
            Lo slug è la chiave: riusarlo aggiorna la scheda invece di crearne una seconda.
          </p>
          <div className="mk-riga-campi">
            <label><span>Slug</span><input name="slug" required placeholder="nome-corto" /></label>
            <label><span>Nome</span><input name="nome" required placeholder="Nome vero" /></label>
            <label><span>Categoria</span>
              <select name="categoria" required defaultValue="creative_ai">
                <option value="creative_ai">Software creativo AI</option>
                <option value="community">Community e metodo</option>
                <option value="creative_intel">Intelligence creativa</option>
                <option value="analytics">Analitica ecommerce</option>
                <option value="tracking">Tracciamento</option>
                <option value="logistica">Logistica e COD</option>
                <option value="formazione">Formazione</option>
              </select>
            </label>
            <label><span>Mercato</span>
              <select name="mercato" defaultValue="usa"><option>usa</option><option>italia</option><option>globale</option></select>
            </label>
            <label><span>Sovrapposizione</span>
              <select name="overlap" defaultValue="parziale"><option>diretto</option><option>parziale</option><option>adiacente</option></select>
            </label>
            <label><span>Minaccia 1-5</span><input name="minaccia" type="number" min={1} max={5} defaultValue={3} /></label>
            <label><span>Prezzo da</span><input name="prezzo_da" type="number" step="1" /></label>
            <label><span>Prezzo a</span><input name="prezzo_a" type="number" step="1" /></label>
            <label><span>Valuta</span>
              <select name="valuta" defaultValue="USD"><option>USD</option><option>EUR</option></select>
            </label>
          </div>
          <label><span>Cosa fa</span><input name="descrizione" placeholder="una riga, non un paragrafo" /></label>
          <label><span>Forza</span><input name="forza" placeholder="la sua arma" /></label>
          <label><span>Dove non arriva</span><input name="debolezza" placeholder="il buco" /></label>
          <label><span>Cosa impariamo</span><input name="cosa_impariamo" placeholder="la conseguenza per noi" /></label>
          <label><span>Sito</span><input name="sito" type="url" placeholder="https://…" /></label>
          <label><span>Fonte del prezzo</span><input name="fonte_url" type="url" placeholder="https://…" /></label>
          <label><span>Verificato il</span><input name="verificato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
          <button className="lp2-cta" type="submit" disabled={busy === "comp"}>
            {busy === "comp" ? "Salvo…" : "Salva"}
          </button>
        </form>
      )}
    </div>
  );
}
