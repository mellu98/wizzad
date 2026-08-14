"use client";

// Il pannello dell'abbonamento.
//
// Una regola sola, e governa tutta la pagina: **si dice cosa succede prima che
// succeda**. Quanto paghi e quando, cosa perdi se disdici e cosa no, da che
// giorno vale un cambio di piano. Il posto dove un cliente si arrabbia non è
// il prezzo — è scoprire una conseguenza dopo averla causata.
//
// I bottoni disponibili non li decide questo file: arrivano da
// `statoAbbonamento`, che è la stessa funzione che la rotta usa per accettare
// o rifiutare. Deciderli qui vorrebbe dire due verità che prima o poi divergono.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { prezzoIn } from "@/lib/valute";
import { useT } from "@/components/LinguaProvider";

type Quadro = {
  stato: string; accesso: boolean; scadenza: string | null; giorni: number | null;
  titolo: string; spiegazione: string;
  puo: { disdire: boolean; riattivare: boolean; riprendere: boolean; cambiarePiano: boolean };
};
type Piano = { slug: string; nome: string; descrizione: string | null; prezzo_mese: number; max_brand: number; max_utenti: number };


const data = (v: string | null) =>
  v ? new Date(v + "T00:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "—";

const MOTIVI = [
  "Costa troppo per quello che uso",
  "Mi manca una funzione",
  "Ho chiuso o messo in pausa il progetto",
  "Uso un altro strumento",
  "Non ho capito come sfruttarlo",
];

export default function Abbonamento({
  quadro, piano, piani, pianoProssimo, canoneTotale, prossimo, scontoAttivo,
  fineSeDisdici, proprietario, posizioni, valuta, tasso, valute,
}: {
  quadro: Quadro; piano: Piano | null; piani: Piano[]; pianoProssimo: string | null;
  canoneTotale: number; prossimo: number; scontoAttivo: number | null;
  fineSeDisdici: { data: string; certa: boolean };
  proprietario: boolean; posizioni: number;
  valuta: string; tasso: number; valute: { codice: string; nome: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [apriDisdetta, setApriDisdetta] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [apriPiani, setApriPiani] = useState(false);
  const t = useT();

  async function invia(corpo: Record<string, unknown>, chiave: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const rotta = corpo.azione === "valuta" ? "/api/impostazioni" : "/api/account";
      const r = await fetch(rotta, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return false; }
      setOk(j.nota ?? (corpo.azione === "valuta"
        ? "Da adesso i prezzi li leggi in " + String(corpo.valuta) + ". L'addebito lo fa Whop nella valuta del prodotto collegato."
        : "Fatto"));
      router.refresh(); return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const nomePiano = (slug: string) => piani.find((p) => p.slug === slug)?.nome ?? slug;
  // Ogni cifra passa da qui: meta' pagina in euro e meta' in dollari e' il
  // modo piu' rapido per far credere a un cliente di pagare due volte.
  const eur = (v: number) => prezzoIn(v, valuta, tasso);

  return (
    <div className="abb">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      <div className={`abb-stato s-${quadro.stato}`}>
        <div className="abb-stato-h">
          <b>{t(quadro.titolo)}</b>
          <span className={quadro.accesso ? "adm-pill good" : "adm-pill bad"}>
            {quadro.accesso ? t("accesso attivo") : t("accesso fermo")}
          </span>
          {quadro.scadenza && (
            <em>
              {quadro.stato === "in_disdetta" ? t("fino al") : quadro.stato === "attivo" ? t("si rinnova il") : "scaduta il"}{" "}
              {data(quadro.scadenza)}
            </em>
          )}
        </div>
        <p>{t(quadro.spiegazione)}</p>

        {/* Il conto, sempre visibile: nessuno deve andare a cercarlo altrove. */}
        <div className="abb-conto">
          <span>
            <em>{t("Valuta")}</em>
            <select className="abb-valuta" value={valuta} disabled={busy === "val"}
              onChange={(e) => invia({ azione: "valuta", valuta: e.target.value }, "val")}>
              {valute.map((v) => <option key={v.codice} value={v.codice}>{v.codice}</option>)}
            </select>
          </span>
          <span><em>{t("Piano")}</em> {piano?.nome ?? "—"}</span>
          <span><em>{t("Canone")}</em> {eur(canoneTotale)}{posizioni > 1 ? ` · ${posizioni} brand` : ""}</span>
          <span>
            <em>{t("Prossimo addebito")}</em>{" "}
            {quadro.stato === "prova" ? `${eur(0)} fino al ${data(quadro.scadenza)}`
              : quadro.stato === "in_disdetta" || !quadro.accesso ? "nessuno"
              : `${eur(prossimo)}${scontoAttivo ? ` (−${scontoAttivo}%)` : ""}`}
          </span>
        </div>

        {valuta !== "EUR" && (
          <p className="abb-nota-valuta">
            Prezzi convertiti col tasso impostato dalla piattaforma ({tasso} {valuta} per 1 €),
            aggiornato a mano — mai col mercato del giorno. Listino di riferimento in euro.
          </p>
        )}

        {pianoProssimo && (
          <div className="abb-programmato">
            Al rinnovo passi a <b>{nomePiano(pianoProssimo)}</b>.
            {proprietario && (
              <button className="skl-ghost" disabled={busy === "annulla"}
                onClick={() => invia({ azione: "abbonamento_piano_annulla" }, "annulla")}>
                Resta su {piano?.nome}
              </button>
            )}
          </div>
        )}
      </div>

      {!proprietario ? (
        <p className="tk-muted" style={{ fontSize: 12, marginTop: 12 }}>
          L&apos;abbonamento lo gestisce chi possiede l&apos;account.
        </p>
      ) : (
        <div className="abb-azioni">
          {quadro.puo.cambiarePiano && (
            <button className="skl-ghost" onClick={() => setApriPiani(!apriPiani)}>
              {apriPiani ? t("Chiudi") : t("Cambia piano")}
            </button>
          )}
          {quadro.puo.riattivare && (
            <button className="lp2-cta" disabled={busy === "riatt"}
              onClick={() => invia({ azione: "abbonamento_riattiva" }, "riatt")}>
              {busy === "riatt" ? "…" : t("Annulla la disdetta")}
            </button>
          )}
          {quadro.puo.riprendere && (
            <button className="lp2-cta" disabled={busy === "ripr"}
              onClick={() => invia({ azione: "abbonamento_riprendi" }, "ripr")}>
              {busy === "ripr" ? "…" : t("Riprendi l'abbonamento")}
            </button>
          )}
          {quadro.puo.disdire && (
            <button className="skl-ghost abb-disdici" onClick={() => setApriDisdetta(!apriDisdetta)}>
              {apriDisdetta ? t("Lascia stare") : t("Disdici")}
            </button>
          )}
        </div>
      )}

      {/* ── Cambio piano ── */}
      {apriPiani && proprietario && (
        <div className="abb-piani">
          {piani.map((p) => {
            const attuale = p.slug === piano?.slug;
            const sale = p.prezzo_mese > (piano?.prezzo_mese ?? 0);
            return (
              <div className={`abb-piano${attuale ? " on" : ""}`} key={p.slug}>
                <b>{p.nome}</b>
                <span className="abb-prezzo">{eur(p.prezzo_mese)}<em>/mese</em></span>
                {p.descrizione && <p>{p.descrizione}</p>}
                <span className="tk-muted">{p.max_brand} brand · {p.max_utenti} persone</span>
                {attuale ? (
                  <span className="adm-pill good">{t("il tuo")}</span>
                ) : (
                  <button className="lp2-cta" disabled={busy === `pl${p.slug}`}
                    onClick={() => invia({ azione: "abbonamento_piano", plan: p.slug }, `pl${p.slug}`)}>
                    {busy === `pl${p.slug}` ? "…" : sale ? t("Passa subito") : t("Passa al rinnovo")}
                  </button>
                )}
                {!attuale && (
                  <em className="abb-quando">
                    {sale
                      ? t("Vale da adesso, la differenza è sul prossimo addebito.")
                      : t("Vale dal prossimo rinnovo: il periodo in corso l'hai già pagato.")}
                  </em>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Disdetta ── */}
      {apriDisdetta && proprietario && (
        <form className="abb-disdetta" onSubmit={(e) => {
          e.preventDefault();
          invia({ azione: "abbonamento_disdici", motivo }, "disd").then((esito) => { if (esito) setApriDisdetta(false); });
        }}>
          <b>{t("Cosa succede se disdici")}</b>
          <ul>
            <li>Continui a usare tutto fino al <b>{data(fineSeDisdici.data)}</b>: quel periodo l&apos;hai già pagato.
              {!fineSeDisdici.certa && <em> (data stimata: non conosciamo il giorno esatto del tuo rinnovo)</em>}</li>
            <li>Dopo, l&apos;accesso si ferma. <b>I dati restano</b> — ordini, creative, Bibbia, spesa: non cancelliamo niente.</li>
            <li>I crediti generativi già comprati restano sul saldo e tornano utilizzabili se riattivi.</li>
            <li>Puoi <b>annullare la disdetta</b> in un clic finché non scade.</li>
          </ul>

          <label>
            <span>Perché? (facoltativo, ma è l&apos;unica cosa che ci fa migliorare)</span>
            <div className="abb-motivi">
              {MOTIVI.map((m) => (
                <button type="button" key={m} className={`abb-motivo${motivo === m ? " on" : ""}`}
                  onClick={() => setMotivo(motivo === m ? "" : m)}>
                  {m}
                </button>
              ))}
            </div>
            <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)}
              placeholder="Scrivi qui se preferisci" />
          </label>

          <div className="abb-azioni">
            <button className="skl-ghost abb-disdici" type="submit" disabled={busy === "disd"}>
              {busy === "disd" ? "…" : t("Conferma la disdetta")}
            </button>
            <button className="lp2-cta" type="button" onClick={() => setApriDisdetta(false)}>
              {t("Resto")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
