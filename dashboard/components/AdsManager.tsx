"use client";

import { useMemo, useState } from "react";
import { VERDETTO_LABEL, type Esito } from "@/lib/ads/verdict";

// Gestione inserzioni con il modello di Meta: tre livelli, si scende
// selezionando una riga, e le colonne restano le stesse.
//
// La differenza sta in quattro colonne che Meta non ha e non può avere:
// CPA reale (dagli ordini attribuiti), CPA consegnato (da quelli pagati),
// tasso di consegna della singola inserzione e verdetto.

export type Livello = "campaign" | "adset" | "ad";

export type RigaAds = {
  id: string;
  level: Livello;
  name: string;
  campaign_id: string | null;
  adset_id: string | null;
  status: string | null;
  effective_status: string | null;
  budget: number | null;
  spend: number;
  impressions: number;
  link_clicks: number;
  frequency: number | null;
  meta_purchases: number;
  meta_value: number;
  ordini_reali: number;
  consegnati: number;
  terminali: number;
  valore_ordini: number;
  cpm: number | null;
  ctr: number | null;
  cpa_meta: number | null;
  cpa_reale: number | null;
  cpa_consegnato: number | null;
  roas_reale: number | null;
  delivery_rate_ad: number | null;
  esito: Esito;
};

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const num = new Intl.NumberFormat("it-IT", { useGrouping: true });
const money = (v: number | null | undefined) => (v == null ? "—" : eur.format(v));
const perc = (v: number | null | undefined, dec = 1) =>
  v == null ? "—" : (100 * v).toFixed(dec).replace(".", ",") + "%";
const dec = (v: number | null | undefined, d = 2) =>
  v == null ? "—" : v.toFixed(d).replace(".", ",");

const LIVELLI: { key: Livello; label: string }[] = [
  { key: "campaign", label: "Campagne" },
  { key: "adset", label: "Gruppi di inserzioni" },
  { key: "ad", label: "Inserzioni" },
];

function statoLabel(r: RigaAds): { testo: string; attiva: boolean } {
  const s = (r.effective_status ?? r.status ?? "").toUpperCase();
  if (s === "ACTIVE") return { testo: "Attiva", attiva: true };
  if (s === "PAUSED") return { testo: "In pausa", attiva: false };
  if (s.includes("DISAPPROVED") || s.includes("REJECT")) return { testo: "Rifiutata", attiva: false };
  if (s.includes("PENDING") || s.includes("REVIEW")) return { testo: "In revisione", attiva: false };
  if (s.includes("ARCHIVED") || s.includes("DELETED")) return { testo: "Archiviata", attiva: false };
  if (s.includes("COMPLETED")) return { testo: "Conclusa", attiva: false };
  return { testo: s ? s.toLowerCase() : "—", attiva: false };
}

export default function AdsManager({
  righe,
  cpaTarget,
  cpaBreakeven,
  attribuzioneParziale,
}: {
  righe: RigaAds[];
  cpaTarget: number | null;
  cpaBreakeven: number | null;
  attribuzioneParziale: boolean;
}) {
  const [livello, setLivello] = useState<Livello>("campaign");
  const [selCampagna, setSelCampagna] = useState<string | null>(null);
  const [selGruppo, setSelGruppo] = useState<string | null>(null);
  const [soloAttive, setSoloAttive] = useState(false);
  const [soloDaDecidere, setSoloDaDecidere] = useState(false);

  const visibili = useMemo(() => {
    let out = righe.filter((r) => r.level === livello);
    if (livello === "adset" && selCampagna) out = out.filter((r) => r.campaign_id === selCampagna);
    if (livello === "ad") {
      if (selGruppo) out = out.filter((r) => r.adset_id === selGruppo);
      else if (selCampagna) out = out.filter((r) => r.campaign_id === selCampagna);
    }
    if (soloAttive) out = out.filter((r) => statoLabel(r).attiva);
    if (soloDaDecidere) out = out.filter((r) => r.esito.verdetto === "stacca" || r.esito.verdetto === "modifica");
    // Ordinate per soldi in gioco: è l'unico ordinamento che serve davvero.
    return [...out].sort((a, b) => b.spend - a.spend);
  }, [righe, livello, selCampagna, selGruppo, soloAttive, soloDaDecidere]);

  const totali = useMemo(() => {
    const t = visibili.reduce((acc, r) => ({
      spend: acc.spend + r.spend,
      impressions: acc.impressions + r.impressions,
      link_clicks: acc.link_clicks + r.link_clicks,
      ordini: acc.ordini + r.ordini_reali,
      consegnati: acc.consegnati + r.consegnati,
      valore: acc.valore + r.valore_ordini,
      meta_purchases: acc.meta_purchases + r.meta_purchases,
    }), { spend: 0, impressions: 0, link_clicks: 0, ordini: 0, consegnati: 0, valore: 0, meta_purchases: 0 });
    return {
      ...t,
      cpm: t.impressions > 0 ? (1000 * t.spend) / t.impressions : null,
      ctr: t.impressions > 0 ? t.link_clicks / t.impressions : null,
      cpa_meta: t.meta_purchases > 0 ? t.spend / t.meta_purchases : null,
      cpa_reale: t.ordini > 0 ? t.spend / t.ordini : null,
      cpa_consegnato: t.consegnati > 0 ? t.spend / t.consegnati : null,
      roas: t.spend > 0 ? t.valore / t.spend : null,
    };
  }, [visibili]);

  function apri(r: RigaAds) {
    if (r.level === "campaign") { setSelCampagna(r.id); setSelGruppo(null); setLivello("adset"); }
    else if (r.level === "adset") { setSelGruppo(r.id); setLivello("ad"); }
  }

  const briciole = [
    selCampagna ? righe.find((r) => r.id === selCampagna)?.name : null,
    selGruppo ? righe.find((r) => r.id === selGruppo)?.name : null,
  ].filter(Boolean) as string[];

  // Il colore del CPA è la lettura più rapida: verde sotto target, ambra fra
  // target e break-even, rosso oltre il muro.
  function classeCpa(v: number | null) {
    if (v == null || cpaTarget == null || cpaBreakeven == null) return "";
    if (v <= cpaTarget) return "am-ok";
    if (v <= cpaBreakeven) return "am-warn";
    return "am-ko";
  }

  return (
    <div className="am">
      <div className="am-bar">
        <div className="am-levels">
          {LIVELLI.map((l) => (
            <button
              key={l.key}
              className={`am-level ${livello === l.key ? "on" : ""}`}
              onClick={() => setLivello(l.key)}
              type="button"
            >
              {l.label}
              <span className="am-level-n">{righe.filter((r) => r.level === l.key).length}</span>
            </button>
          ))}
        </div>
        <div className="am-filters">
          <label className="am-check">
            <input type="checkbox" checked={soloAttive} onChange={(e) => setSoloAttive(e.target.checked)} />
            Solo attive
          </label>
          <label className="am-check">
            <input type="checkbox" checked={soloDaDecidere} onChange={(e) => setSoloDaDecidere(e.target.checked)} />
            Solo da decidere
          </label>
        </div>
      </div>

      {(briciole.length > 0 || soloDaDecidere) && (
        <div className="am-crumbs">
          <button className="am-crumb-reset" type="button"
            onClick={() => { setSelCampagna(null); setSelGruppo(null); }}>
            Tutto l&apos;account
          </button>
          {briciole.map((b, i) => <span key={i} className="am-crumb">› {b}</span>)}
        </div>
      )}

      {attribuzioneParziale && (
        <div className="am-avviso">
          L&apos;attribuzione copre meno del 60% degli ordini: dove manca il dato reale il verdetto
          usa gli acquisti dichiarati da Meta, e lo dice nella riga.
        </div>
      )}

      <div className="am-scroll">
        <table className="am-table">
          <thead>
            <tr>
              <th className="am-sticky am-th-name">Nome</th>
              <th>Consegna</th>
              <th className="am-r">Budget</th>
              <th className="am-r">Spesa</th>
              <th className="am-r">Impress.</th>
              <th className="am-r">CPM</th>
              <th className="am-r">CTR</th>
              <th className="am-r">Acquisti Meta</th>
              <th className="am-r">CPA Meta</th>
              <th className="am-r am-own">Ordini reali</th>
              <th className="am-r am-own">CPA reale</th>
              <th className="am-r am-own">CPA consegnato</th>
              <th className="am-r am-own">Consegna %</th>
              <th className="am-r">ROAS reale</th>
              <th className="am-own">Verdetto</th>
            </tr>
          </thead>
          <tbody>
            {visibili.length === 0 && (
              <tr><td colSpan={15} className="am-empty">Nessuna riga con questi filtri.</td></tr>
            )}
            {visibili.map((r) => {
              const st = statoLabel(r);
              const apribile = r.level !== "ad";
              return (
                <tr key={r.id} className={r.esito.verdetto === "stacca" ? "am-row-ko" : ""}>
                  {/* Il flex sta sul contenitore INTERNO: display:flex su un
                      <td> lo toglie dal layout tabellare e le celle successive
                      scivolano sotto la colonna sticky, stampandosi sopra il
                      nome — era il bug delle righe sovrapposte. */}
                  <td className="am-sticky am-name">
                    <span className="am-name-in">
                      <span className={`am-dot ${st.attiva ? "on" : ""}`} />
                      {apribile ? (
                        <button className="am-open" type="button" onClick={() => apri(r)}>{r.name}</button>
                      ) : (
                        <span className="am-plain">{r.name}</span>
                      )}
                    </span>
                  </td>
                  <td><span className={`am-status ${st.attiva ? "on" : ""}`}>{st.testo}</span></td>
                  <td className="am-r">{r.budget != null ? money(r.budget) + "/g" : "—"}</td>
                  <td className="am-r am-strong">{money(r.spend)}</td>
                  <td className="am-r">{num.format(r.impressions)}</td>
                  <td className="am-r">{money(r.cpm)}</td>
                  <td className="am-r">{r.ctr != null ? dec(r.ctr, 2) + "%" : "—"}</td>
                  <td className="am-r">{r.meta_purchases ? num.format(Math.round(r.meta_purchases)) : "—"}</td>
                  <td className="am-r">{money(r.cpa_meta)}</td>
                  <td className="am-r am-own">{r.ordini_reali ? num.format(r.ordini_reali) : "—"}</td>
                  <td className={`am-r am-own am-strong ${classeCpa(r.cpa_reale)}`}>{money(r.cpa_reale)}</td>
                  <td className={`am-r am-own ${classeCpa(r.cpa_consegnato)}`}>{money(r.cpa_consegnato)}</td>
                  <td className="am-r am-own">{perc(r.delivery_rate_ad)}</td>
                  <td className="am-r">{r.roas_reale != null ? dec(r.roas_reale) + "×" : "—"}</td>
                  <td className="am-own">
                    <details className="am-verdict-wrap">
                      <summary className={`am-verdict am-v-${r.esito.verdetto}`}>
                        {VERDETTO_LABEL[r.esito.verdetto]}
                        {r.esito.fonte_ordini === "meta" && <span className="am-fonte" title="Nessun ordine attribuito: verdetto sui dati Meta">~</span>}
                      </summary>
                      <div className="am-verdict-detail">
                        <p className="am-motivo">{r.esito.motivo}</p>
                        <p className="am-azione">{r.esito.azione}</p>
                        {r.esito.cpa_ottimistico != null && (
                          <p className="am-range">
                            {r.esito.cpa_pessimistico != null
                              ? `CPA plausibile fra ${money(r.esito.cpa_ottimistico)} e ${money(r.esito.cpa_pessimistico)} (90%)`
                              : `CPA plausibile da ${money(r.esito.cpa_ottimistico)} in su: senza ordini non c'è un limite superiore`}
                          </p>
                        )}
                        {r.esito.rischio_errore != null && (
                          <p className="am-range">
                            Rischio di sbagliare: {(100 * r.esito.rischio_errore).toFixed(1).replace(".", ",")}%
                          </p>
                        )}
                      </div>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {visibili.length > 0 && (
            <tfoot>
              <tr>
                <td className="am-sticky am-name am-strong">Totale · {visibili.length} righe</td>
                <td />
                <td />
                <td className="am-r am-strong">{money(totali.spend)}</td>
                <td className="am-r">{num.format(totali.impressions)}</td>
                <td className="am-r">{money(totali.cpm)}</td>
                <td className="am-r">{totali.ctr != null ? dec(100 * totali.ctr, 2) + "%" : "—"}</td>
                <td className="am-r">{totali.meta_purchases ? num.format(Math.round(totali.meta_purchases)) : "—"}</td>
                <td className="am-r">{money(totali.cpa_meta)}</td>
                <td className="am-r am-own">{totali.ordini ? num.format(totali.ordini) : "—"}</td>
                <td className={`am-r am-own am-strong ${classeCpa(totali.cpa_reale)}`}>{money(totali.cpa_reale)}</td>
                <td className={`am-r am-own ${classeCpa(totali.cpa_consegnato)}`}>{money(totali.cpa_consegnato)}</td>
                <td className="am-r am-own">—</td>
                <td className="am-r">{totali.roas != null ? dec(totali.roas) + "×" : "—"}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <p className="am-legenda">
        Le colonne evidenziate non esistono in Meta: nascono dall&apos;incrocio fra attribuzione
        Track&apos;em e stati COD. Un&apos;inserzione a {money(cpaTarget)} che consegna poco è più cara
        di una più costosa che consegna. Verde sotto il CPA target, ambra fino al break-even
        ({money(cpaBreakeven)}), rosso oltre.
      </p>
    </div>
  );
}
