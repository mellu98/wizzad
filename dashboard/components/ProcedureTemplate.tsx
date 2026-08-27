"use client";

// I template: la parte della procedura che non si legge, si copia.
//
// Un recap WhatsApp, un messaggio per il gruppo, un prompt da far incollare
// al cliente. Tre cose che l'interfaccia deve fare bene, e nessuna è
// «mostrare il testo»:
//
// 1. **dire quanti buchi restano** prima di copiare. Un [NOME CLIENTE]
//    incollato in un gruppo di clienti si vede, e non si ritira;
// 2. **compilare i buchi qui**, non a mano nell'editor di WhatsApp;
// 3. **copiare in un gesto**, perché è il gesto che si fa dieci volte al
//    giorno.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { compila, segnaposti } from "@/lib/delivery-conti";

type T = {
  id: number; nome: string; tipo: string; corpo: string;
  quando: string | null; modello: string | null; allega: string | null;
  atteso: string | null; usato: number; pagina_id: number | null;
};

const ICONA: Record<string, string> = {
  recap: "📋", messaggio: "💬", prompt: "✦", scheda: "▤", email: "✉",
};

function Uno({ t, spazio }: { t: T; spazio: string }) {
  const [aperto, setAperto] = useState(false);
  const [valori, setValori] = useState<Record<string, string>>({});
  const [copiato, setCopiato] = useState(false);

  const buchi = useMemo(() => segnaposti(t.corpo), [t.corpo]);
  const testo = useMemo(() => compila(t.corpo, valori), [t.corpo, valori]);
  const restano = useMemo(() => segnaposti(testo).length, [testo]);

  async function copia() {
    try {
      await navigator.clipboard.writeText(testo);
      setCopiato(true);
      setTimeout(() => setCopiato(false), 2200);
      // Il contatore serve a sapere quali template servono davvero: quelli
      // che nessuno copia sono documentazione, non strumenti.
      void fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, azione: "template_usato", template_id: t.id }),
      }).catch(() => null);
    } catch {
      setCopiato(false);
    }
  }

  return (
    <div className={`kb-tpl ${aperto ? "on" : ""}`}>
      <button className="kb-tpl-testa" type="button" onClick={() => setAperto((a) => !a)}>
        <span className="kb-tpl-ic">{ICONA[t.tipo] ?? "▤"}</span>
        <b>{t.nome}</b>
        {/* Il numero dei buchi sta sulla testa e non dentro: è l'informazione
            che serve PRIMA di aprire, quando si sta decidendo se c'è tempo. */}
        {buchi.length > 0 && <span className="kb-tpl-buchi">{buchi.length} da riempire</span>}
        <span className="kb-tpl-frec">{aperto ? "▴" : "▾"}</span>
      </button>

      {aperto && (
        <div className="kb-tpl-corpo">
          {(t.quando || t.modello || t.allega) && (
            <dl className="kb-tpl-meta">
              {t.quando && <><dt>quando</dt><dd>{t.quando}</dd></>}
              {t.modello && <><dt>modello</dt><dd>{t.modello}</dd></>}
              {t.allega && <><dt>allega</dt><dd>{t.allega}</dd></>}
            </dl>
          )}

          {buchi.length > 0 && (
            <div className="kb-tpl-campi">
              {buchi.map((b) => (
                <label key={b}>
                  <span>{b.toLowerCase()}</span>
                  <input
                    value={valori[b] ?? ""}
                    onChange={(e) => setValori((v) => ({ ...v, [b]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          )}

          <pre className="kb-tpl-testo">{testo}</pre>

          {t.atteso && <p className="kb-tpl-atteso"><b>Output atteso:</b> {t.atteso}</p>}

          <div className="kb-tpl-azioni">
            <button className="tk-btn" type="button" onClick={copia}>
              {copiato ? "✓ copiato" : "copia"}
            </button>
            {/* Copiare con dei buchi aperti è legittimo — a volte si finisce
                nel messaggio — ma deve essere una scelta, non una svista. */}
            {restano > 0 && (
              <span className="kb-tpl-avviso">
                {restano === 1 ? "resta un buco da riempire" : `restano ${restano} buchi da riempire`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProcedureTemplate({ spazio, paginaId, iniziali, puoScrivere }: {
  spazio: string; paginaId: number | null; iniziali: T[]; puoScrivere: boolean;
}) {
  const router = useRouter();
  const [nuovo, setNuovo] = useState(false);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("messaggio");
  const [corpo, setCorpo] = useState("");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function crea(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !nome.trim()) return;
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, azione: "template_crea", pagina_id: paginaId, nome: nome.trim(), tipo, corpo }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non creato"); return; }
      setNome(""); setCorpo(""); setNuovo(false); router.refresh();
    } catch (err) { setErrore((err as Error).message); }
    finally { setBusy(false); }
  }

  if (!iniziali.length && !puoScrivere) return null;

  return (
    <section className="kb-tpls">
      <h3>Da copiare</h3>
      {iniziali.map((t) => <Uno key={t.id} t={t} spazio={spazio} />)}

      {puoScrivere && (nuovo ? (
        <form className="kb-nuovo" onSubmit={crea}>
          <div className="kb-nuovo-riga">
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="messaggio">messaggio</option>
              <option value="recap">recap</option>
              <option value="prompt">prompt</option>
              <option value="scheda">scheda</option>
              <option value="email">email</option>
            </select>
            <input className="kb-nuovo-nome" value={nome} placeholder="Nome — «Recap dopo la call»"
                   onChange={(e) => setNome(e.target.value)} autoFocus />
          </div>
          <textarea className="kb-edit-corpo" style={{ minHeight: 200 }} value={corpo}
                    onChange={(e) => setCorpo(e.target.value)}
                    placeholder="Il testo. I buchi si scrivono in [MAIUSCOLO FRA PARENTESI QUADRE]." />
          {errore && <div className="mk-errore">{errore}</div>}
          <div className="kb-nuovo-azioni">
            <button className="tk-btn" type="submit" disabled={busy || !nome.trim()}>
              {busy ? "creo…" : "salva"}
            </button>
            <button className="kb-link" type="button" onClick={() => setNuovo(false)}>annulla</button>
          </div>
        </form>
      ) : (
        <button className="kb-nuovo-apri min" type="button" onClick={() => setNuovo(true)}>＋ template</button>
      ))}
    </section>
  );
}
