"use client";

// Importare un documento intero.
//
// Un export di Notion arriva come un blocco solo, e la sola domanda che
// conta è «a che livello lo taglio». La si risponde MOSTRANDO il conto —
// dodici pagine lunghe o novanta corte, coi primi titoli di ognuna — invece
// di far indovinare e poi far cancellare novanta pagine a mano.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Taglio = { taglio: number; pagine: number; titoli: string[] };

export default function ProcedureImporta({ spazio }: { spazio: string }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [testo, setTesto] = useState("");
  const [tagli, setTagli] = useState<Taglio[] | null>(null);
  const [scelto, setScelto] = useState(2);
  const [annida, setAnnida] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  const [nomeFile, setNomeFile] = useState<string | null>(null);
  /** cosa l'import ha tolto dal documento: si dichiara prima, non dopo */
  const [tolto, setTolto] = useState<{ immagini: number; proprieta: number } | null>(null);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, ...payload }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return null; }
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(false); }
  }

  if (!aperto) {
    return (
      <button className="kb-nuovo-apri min" type="button" onClick={() => setAperto(true)}>
        ⤓ importa un documento
      </button>
    );
  }

  return (
    <div className="kb-nuovo">
      <b>Importa</b>
      <p className="tk-muted">
        Carica l&apos;HTML di un export di Notion, o incolla del Markdown. I titoli diventano
        pagine, e quanto scendere lo scegli dopo aver visto il conto — per una procedura la
        risposta giusta è quasi sempre «una pagina sola». Recap e prompt escono dal testo e
        diventano template da copiare.
      </p>

      {/* Il file, non solo l'incolla: un export di Notion sono duecento
          kilobyte di HTML, e incollarli a mano è il passaggio in cui si
          perde metà documento senza accorgersene. */}
      <label className="kb-file">
        <input
          type="file" accept=".html,.htm,.md,.txt,text/html,text/markdown,text/plain"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setErrore(null); setFatto(null); setTagli(null);
            try {
              const t = await f.text();
              setTesto(t);
              setNomeFile(`${f.name} · ${Math.round(t.length / 1000)} mila caratteri`);
            } catch (err) { setErrore((err as Error).message); }
          }}
        />
        <span>{nomeFile ?? "scegli il file esportato da Notion"}</span>
      </label>

      <textarea
        className="kb-edit-corpo" style={{ minHeight: 150 }} value={testo}
        onChange={(e) => { setTesto(e.target.value); setTagli(null); setFatto(null); setNomeFile(null); }}
        placeholder="…oppure incolla qui il documento."
      />

      {/* Quello che l'import toglie si dichiara PRIMA di importare: uno
          screenshot che manca in una procedura è un pezzo di istruzione che
          manca, e va saputo adesso — non scoprendolo in call. */}
      {tolto && tolto.immagini > 0 && (
        <p className="kb-nota">
          {tolto.immagini === 1
            ? "Un'immagine non entra: i file di Notion puntano a una cartella che non abbiamo."
            : `${tolto.immagini} immagini non entrano: i file di Notion puntano a una cartella che non abbiamo.`}
          {" "}Il testo resta tutto. Le schermate si ricaricano a mano dove servono.
        </p>
      )}

      {tagli && (
        <div className="kb-tagli">
          {tagli.map((t) => (
            <button
              key={t.taglio} type="button"
              className={`kb-taglio ${scelto === t.taglio ? "on" : ""}`}
              onClick={() => setScelto(t.taglio)}
            >
              <b>{t.pagine} {t.pagine === 1 ? "pagina" : "pagine"}</b>
              <span>
                {t.taglio === 0
                  ? "tutto in una pagina sola — è il caso di una procedura"
                  : `tagliando ai titoli di livello ${t.taglio}`}
              </span>
              <span className="kb-taglio-t">{t.titoli.join(" · ")}{t.pagine > t.titoli.length && " …"}</span>
            </button>
          ))}
          {scelto > 0 && (
            <label className="kb-pub">
              <input type="checkbox" checked={annida} onChange={(e) => setAnnida(e.target.checked)} />
              annida i titoli più profondi come sottopagine
            </label>
          )}
        </div>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
      {fatto && <div className="kb-cred"><b>{fatto}</b></div>}

      <div className="kb-nuovo-azioni">
        {!tagli ? (
          <button className="tk-btn" type="button" disabled={busy || testo.trim().length < 40}
                  onClick={async () => {
                    const j = await post({ azione: "importa_anteprima", testo });
                    if (j) {
                      setTagli(j.tagli as Taglio[]);
                      setTolto({ immagini: Number(j.immagini) || 0, proprieta: Number(j.proprieta) || 0 });
                    }
                  }}>
            {busy ? "guardo…" : "guarda cosa esce"}
          </button>
        ) : (
          <button className="tk-btn" type="button" disabled={busy}
                  onClick={async () => {
                    const j = await post({ azione: "importa", testo, taglio: scelto, profondita: annida ? 3 : 1 });
                    if (!j) return;
                    // Aggiornate e nuove si dicono separate: reimportare una
                    // procedura corretta è la cosa normale qui, e «3 pagine
                    // importate» su un aggiornamento farebbe temere tre copie.
                    const nuove = Number(j.pagine) || 0;
                    const agg = Number(j.aggiornate) || 0;
                    const pezzi = [
                      nuove > 0 && `${nuove} ${nuove === 1 ? "pagina nuova" : "pagine nuove"}`,
                      agg > 0 && `${agg} ${agg === 1 ? "aggiornata" : "aggiornate"} (la versione di prima è nello storico)`,
                    ].filter(Boolean);
                    setFatto(
                      (pezzi.length ? pezzi.join(", ") : "niente da importare")
                      + (Number(j.template) > 0 ? `, ${j.template} template staccati (recap e prompt).` : "."),
                    );
                    setTesto(""); setTagli(null); setNomeFile(null);
                    router.refresh();
                  }}>
            {busy ? "importo…" : "importa"}
          </button>
        )}
        <button className="kb-link" type="button" onClick={() => { setAperto(false); setTagli(null); }}>
          chiudi
        </button>
      </div>
    </div>
  );
}
