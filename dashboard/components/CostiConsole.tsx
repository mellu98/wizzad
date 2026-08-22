"use client";

/**
 * La console dei costi.
 *
 * Cinque schede, e l'ordine è quello in cui si decide un prezzo:
 *
 *   1. **Per output** — quanto costa una clip da 8 secondi. È la tabella che
 *      va al commerciale, e ha un bottone che la scarica in CSV;
 *   2. **Per ad** — quanto costa un'ad intera, che è la cosa che vendi;
 *   3. **Per cliente** — chi consuma quanto, e quanta parte del suo canone;
 *   4. **Per piano** — ricavo medio meno costo medio, per tier;
 *   5. **Listino** — il prezzo di un credito, con le sue date, e la
 *      riconciliazione con la fattura del fornitore.
 *
 * Il numero in cima non è il totale: è **quanta parte del totale è verificata**.
 * Un cruscotto che mostra 98,94 € senza dire da dove vengono è un cruscotto che
 * si crede.
 */

import { useState } from "react";
import Link from "next/link";
import type { Quadro } from "@/lib/costi";

const eur = (v: number | null | undefined, d = 2) =>
  v == null ? "—" : new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toFixed(0)}%`);
const mese = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("it-IT", { month: "long", year: "numeric" });

type Tab = "output" | "progetti" | "brand" | "piani" | "listino" | "coda";

const LIVELLO: Record<string, { testo: string; classe: string }> = {
  in_perdita: { testo: "in perdita", classe: "cst-crit" },
  attenzione: { testo: "attenzione", classe: "cst-warn" },
  senza_ricavo: { testo: "costo della prova", classe: "cst-info" },
  ok: { testo: "ok", classe: "" },
};

export default function CostiConsole({ quadro }: { quadro: Quadro }) {
  const [tab, setTab] = useState<Tab>("output");
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);

  // Il prezzo nuovo
  const [pz, setPz] = useState({ fornitore: "kie", unita: "credito", prezzo_origine: "", valuta_origine: "USD", cambio: "1.10", valid_from: "", fonte: "" });

  // La riconciliazione: si incolla la fattura, una riga per riga.
  const [ric, setRic] = useState({ fornitore: "kie", da: "", a: "", cambio: "1.10", testo: "" });

  async function post(body: Record<string, unknown>) {
    setBusy(true); setEsito(null);
    try {
      const r = await fetch("/api/admin/costi", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!j.ok) { setEsito(`Non fatto: ${j.error}`); return null; }
      return j;
    } catch { setEsito("Non ha risposto"); return null; }
    finally { setBusy(false); }
  }

  async function salvaPrezzo() {
    const origine = Number(pz.prezzo_origine.replace(",", "."));
    const cambio = Number(pz.cambio.replace(",", ".")) || 1;
    if (!(origine > 0)) { setEsito("Serve il prezzo di un'unità."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pz.valid_from)) { setEsito("Serve la data da cui vale (YYYY-MM-DD)."); return; }
    const j = await post({
      azione: "prezzo", fornitore: pz.fornitore, unita: pz.unita,
      prezzo_eur: origine / cambio, prezzo_origine: origine,
      valuta_origine: pz.valuta_origine, cambio,
      valid_from: pz.valid_from, fonte: pz.fonte || null,
    });
    if (j) { setEsito("Prezzo aggiunto. Il precedente è stato chiuso il giorno prima: la storia resta com'era."); location.reload(); }
  }

  async function lanciaRiconciliazione() {
    // Una riga per riga: «id;importo» oppure «id<tab>importo». È il formato in
    // cui esce una fattura incollata da un foglio, e chiedere un CSV formale
    // significherebbe non farla mai.
    const righe = ric.testo.split("\n").map((r) => r.trim()).filter(Boolean).map((r) => {
      const parti = r.split(/[;\t,]/).map((x) => x.trim());
      return { external_id: parti[0] || null, importo: Number((parti[1] ?? "").replace(",", ".")) || 0 };
    }).filter((r) => r.external_id);
    if (righe.length === 0) { setEsito("Nessuna riga leggibile: serve «id;importo», una per riga."); return; }
    if (!ric.da || !ric.a) { setEsito("Serve il periodo della fattura."); return; }
    const j = await post({
      azione: "riconcilia", fornitore: ric.fornitore, da: ric.da, a: ric.a,
      cambio: Number(ric.cambio.replace(",", ".")) || 1, valuta_origine: "USD", righe,
    });
    if (j) {
      setEsito(
        j.stato === "chiusa"
          ? `Il conto chiude: scarto ${(Number(j.scarto) * 100).toFixed(1)}%${j.orfane ? `, ma ${j.orfane} righe della fattura non corrispondono a nessuna generazione registrata.` : "."}`
          : `Fuori soglia: scarto ${(Number(j.scarto) * 100).toFixed(1)}%${j.orfane ? `, ${j.orfane} righe orfane.` : "."}`,
      );
      location.reload();
    }
  }

  const s = quadro.solidita;

  return (
    <>
      {/* ── Il cappello: non il totale, ma quanto del totale è verificato ── */}
      <div className="cst-kpi">
        <div className="cst-k">
          <span className="cst-k-t">Costo registrato</span>
          <b>{eur(s.totale)}</b>
          <em>{s.quotaReale == null ? "niente da pesare" : `${pct(s.quotaReale)} verificato sui crediti del fornitore`}</em>
        </div>
        <div className="cst-k">
          <span className="cst-k-t">Ancora stima</span>
          <b className={s.stimato > 0 ? "cst-warn" : undefined}>{eur(s.stimato)}</b>
          <em>prenotazioni mai confermate: senza prezzo a listino restano ipotesi</em>
        </div>
        <div className="cst-k">
          <span className="cst-k-t">Bruciato</span>
          <b className={quadro.bruciato.euro > 0 ? "cst-crit" : undefined}>{eur(quadro.bruciato.euro)}</b>
          <em>
            {quadro.bruciato.generazioni} andate a vuoto, di cui {quadro.bruciato.senzaAddebito} senza addebito
            {" — "}quelle costano tempo, non soldi
          </em>
        </div>
        <div className="cst-k">
          <span className="cst-k-t">Clienti da guardare</span>
          <b className={quadro.allarmi.some((a) => a.livello === "in_perdita") ? "cst-crit" : quadro.allarmi.length ? "cst-warn" : undefined}>
            {quadro.allarmi.length}
          </b>
          <em>questo mese, sopra metà del canone o senza canone</em>
        </div>
      </div>

      {quadro.allarmi.length > 0 && (
        <div className="panel cst-allarmi">
          <h3>Chi sta erodendo il margine, adesso</h3>
          <ul>
            {quadro.allarmi.map((a) => (
              <li key={a.brand} className={LIVELLO[a.livello]?.classe}>
                <b>{a.nome ?? a.brand}</b>
                <span>{eur(a.costo)} di generazione contro {a.ricavo == null ? "nessun canone" : `${eur(a.ricavo)} di canone`}</span>
                <i>{a.quota == null ? LIVELLO[a.livello]?.testo : `${pct(a.quota)} del canone`}</i>
              </li>
            ))}
          </ul>
          <p className="cst-nota">
            Un account senza canone che consuma non è un cliente in perdita: è il costo di far provare,
            ed è previsto. Tenerlo a quota zero fra i clienti sani sarebbe il modo di non accorgersene mai.
          </p>
        </div>
      )}

      <div className="cst-tabs">
        {([["output", "Per output"], ["progetti", "Per ad"], ["brand", "Per cliente"], ["piani", "Per piano"], ["listino", "Listino e fattura"], ["coda", "Coda e ritmo"]] as [Tab, string][])
          .map(([k, l]) => (
            <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
          ))}
      </div>

      {esito && <div className="panel cst-esito">{esito}</div>}

      {/* ── 1. Per tipo di output ── */}
      {tab === "output" && (
        <div className="panel">
          <div className="cst-testa">
            <h3>Costo per tipo di output</h3>
            <a className="cst-csv" href="/api/admin/costi?tabella=output&formato=csv">Scarica CSV</a>
          </div>
          <div className="cst-scroll">
            <table className="tbl cst-tbl">
              <thead>
                <tr>
                  <th>Tipo</th><th>Modello</th><th className="r">Fatte</th><th className="r">A vuoto</th>
                  <th className="r">Medio</th><th className="r">Mediano</th><th className="r">Min–Max</th>
                  <th className="r">Totale</th><th className="r">Bruciato</th><th className="r">Attesa</th><th>Base</th>
                </tr>
              </thead>
              <tbody>
                {quadro.output.map((r) => (
                  <tr key={`${r.tipo_output}·${r.model}`}>
                    <td><b>{r.tipo_output}</b>{r.durata_media_s ? <em className="cst-sub"> media {r.durata_media_s}s</em> : null}</td>
                    <td className="cst-mono">{r.model}</td>
                    <td className="r">{r.riuscite}</td>
                    <td className="r">{r.fallite || "—"}</td>
                    <td className="r">{eur(r.costo_medio, 4)}</td>
                    <td className="r"><b>{eur(r.costo_mediano, 4)}</b></td>
                    <td className="r cst-sub">{r.costo_min == null ? "—" : `${eur(r.costo_min, 3)}–${eur(r.costo_max, 3)}`}</td>
                    <td className="r">{eur(r.costo_totale)}</td>
                    <td className="r">{r.costo_bruciato ? eur(r.costo_bruciato, 4) : "—"}</td>
                    <td className="r cst-sub">{r.latenza_media_s ? `${r.latenza_media_s}s` : "—"}</td>
                    <td>
                      {r.righe_stimate > 0
                        ? <span className="cst-warn">{r.righe_stimate} stime su {r.generazioni}</span>
                        : <span className="cst-ok">reale</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cst-nota">
            La <b>mediana</b> vale più della media per fare un prezzo: una clip da 15 secondi in mezzo a
            cento da 5 sposta la media e non sposta quello che devi far pagare. La colonna <b>Base</b> dice
            se il numero viene dai crediti del fornitore o da una prenotazione mai confermata.
          </p>
        </div>
      )}

      {/* ── 2. Per ad intera ── */}
      {tab === "progetti" && (
        <div className="panel">
          <div className="cst-testa">
            <h3>Costo di un&apos;ad intera</h3>
            <a className="cst-csv" href="/api/admin/costi?tabella=progetti&formato=csv">Scarica CSV</a>
          </div>
          <div className="cst-scroll">
            <table className="tbl cst-tbl">
              <thead>
                <tr><th>Progetto</th><th>Formato</th><th>Cliente</th><th className="r">Clip</th><th className="r">Immagini</th>
                  <th className="r">Secondi</th><th className="r">A vuoto</th><th className="r">Costo</th><th className="r">€/secondo</th></tr>
              </thead>
              <tbody>
                {quadro.progetti.map((p) => (
                  <tr key={p.project_id}>
                    <td><Link className="day-link" href={`/studio/${p.project_id}`}>#{p.project_id}</Link></td>
                    <td>{p.formato}</td>
                    <td className="cst-sub">{p.brand}</td>
                    <td className="r">{p.clip}</td>
                    <td className="r">{p.immagini}</td>
                    <td className="r">{p.secondi_video ?? "—"}</td>
                    <td className="r">{p.fallite || "—"}</td>
                    <td className="r"><b>{eur(p.costo_eur)}</b></td>
                    <td className="r cst-sub">{p.secondi_video ? eur((p.costo_eur ?? 0) / p.secondi_video, 3) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cst-nota">
            «Mini-VSL» e «VSL» non sono generazioni: sono progetti fatti di decine di generazioni, e il
            fattore che decide il conto è il <b>numero di scene</b>, non il nome del formato. Il costo per
            secondo è la colonna con cui confrontare due ad di lunghezza diversa.
          </p>
        </div>
      )}

      {/* ── 3. Per cliente ── */}
      {tab === "brand" && (
        <div className="panel">
          <div className="cst-testa">
            <h3>Costo per cliente, mese per mese</h3>
            <a className="cst-csv" href="/api/admin/costi?tabella=brand&formato=csv">Scarica CSV</a>
          </div>
          <div className="cst-scroll">
            <table className="tbl cst-tbl">
              <thead>
                <tr><th>Cliente</th><th>Mese</th><th>Piano</th><th className="r">Generazioni</th>
                  <th className="r">Costo</th><th className="r">Bruciato</th><th className="r">Canone</th><th className="r">Quota</th></tr>
              </thead>
              <tbody>
                {quadro.brand.map((b) => (
                  <tr key={`${b.brand}·${b.mese}`}>
                    <td><Link className="day-link" href={`/admin/account/${b.brand}`}>{b.nome ?? b.brand}</Link></td>
                    <td className="cst-sub">{mese(b.mese)}</td>
                    <td className="cst-sub">{b.piano ?? "—"}</td>
                    <td className="r">{b.generazioni}</td>
                    <td className="r"><b>{eur(b.costo_eur)}</b></td>
                    <td className="r">{b.costo_bruciato ? eur(b.costo_bruciato, 3) : "—"}</td>
                    <td className="r">{eur(b.ricavo_mese)}</td>
                    <td className={`r ${(b.quota_ricavo ?? 0) >= 1 ? "cst-crit" : (b.quota_ricavo ?? 0) >= 0.5 ? "cst-warn" : ""}`}>
                      {b.quota_ricavo == null ? <span className="cst-sub">senza canone</span> : pct(b.quota_ricavo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 4. Per piano ── */}
      {tab === "piani" && (
        <div className="panel">
          <div className="cst-testa">
            <h3>Margine per piano</h3>
            <a className="cst-csv" href="/api/admin/costi?tabella=piani&formato=csv">Scarica CSV</a>
          </div>
          <div className="cst-scroll">
            <table className="tbl cst-tbl">
              <thead>
                <tr><th>Piano</th><th className="r">Account</th><th className="r">Ricavo medio</th>
                  <th className="r">Costo medio</th><th className="r">Margine</th><th className="r">%</th><th className="r">Bruciato</th></tr>
              </thead>
              <tbody>
                {quadro.piani.map((p) => (
                  <tr key={p.piano}>
                    <td><b>{p.nome_piano ?? p.piano}</b></td>
                    <td className="r">{p.account}</td>
                    <td className="r">{eur(p.ricavo_medio)}</td>
                    <td className="r">{eur(p.costo_medio, 3)}</td>
                    <td className="r"><b>{eur(p.margine_medio)}</b></td>
                    <td className={`r ${(p.margine_pct ?? 1) < 0.5 ? "cst-warn" : ""}`}>{pct(p.margine_pct)}</td>
                    <td className="r">{p.bruciato_totale ? eur(p.bruciato_totale, 3) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cst-nota">
            Gli account in prova entrano nel <b>costo</b> e non nel <b>ricavo</b>: è l&apos;unico modo di
            vedere quanto costa far provare invece di scoprirlo a fine mese.
          </p>
        </div>
      )}

      {/* ── 6. La coda: cosa sta girando adesso ── */}
      {tab === "coda" && (
        <>
          <div className="panel">
            <h3>Cosa sta girando adesso</h3>
            {quadro.coda.length === 0 ? (
              <p className="cst-nota" style={{ margin: 0 }}>
                Nessuna generazione in volo. Il picco misurato sulla storia è di <b>22 insieme</b>:
                succedeva perché «Genera tutto» faceva partire tutte le scene senza aspettare, e
                nessuno teneva il conto. Adesso il freno è a {6} per brand.
              </p>
            ) : (
              <div className="cst-scroll">
                <table className="cst-tbl">
                  <thead>
                    <tr><th>Cliente</th><th className="r">In volo</th><th className="r">Immagini</th>
                      <th className="r">Clip</th><th className="r">Progetti</th>
                      <th className="r">Attesa più lunga</th><th className="r">Appese</th></tr>
                  </thead>
                  <tbody>
                    {quadro.coda.map((c) => (
                      <tr key={c.brand}>
                        <td><b>{c.brand}</b></td>
                        <td className={`r ${c.in_volo > 6 ? "cst-warn" : ""}`}>{c.in_volo}</td>
                        <td className="r">{c.immagini}</td>
                        <td className="r">{c.clip}</td>
                        <td className="r">{c.progetti}</td>
                        <td className="r">{c.attesa_max_s == null ? "—" : `${Math.round(c.attesa_max_s / 60)} min`}</td>
                        <td className={`r ${c.appesi > 0 ? "cst-crit" : ""}`}>{c.appesi || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="cst-nota">
              <b>Appese</b> sono le generazioni in volo da più di venti minuti. Non sono
              necessariamente perse — spesso si chiudono al giro di riconciliazione dopo — ma
              finché restano lì il budget prenotato è occupato e in pagina la scena gira per
              sempre. Se il numero non scende, o il fornitore non risponde o nessuno le sta
              chiudendo.
            </p>
          </div>

          <div className="panel">
            <h3>Quanto ci mette una generazione</h3>
            <div className="cst-scroll">
              <table className="cst-tbl">
                <thead>
                  <tr><th>Tipo</th><th className="r">Campioni</th><th className="r">Mediana</th>
                    <th className="r">9 su 10 entro</th><th className="r">La più lenta</th></tr>
                </thead>
                <tbody>
                  {quadro.ritmo.map((r) => (
                    <tr key={r.kind}>
                      <td><b>{r.kind === "image" ? "immagine" : r.kind === "video" ? "clip" : r.kind}</b></td>
                      <td className="r">{r.campioni}</td>
                      <td className="r"><b>{r.mediana_s == null ? "—" : `${r.mediana_s}s`}</b></td>
                      <td className="r">{r.p90_s == null ? "—" : `${r.p90_s}s`}</td>
                      <td className={`r ${(r.max_s ?? 0) > 600 ? "cst-warn" : ""}`}>
                        {r.max_s == null ? "—" : `${Math.round(r.max_s / 60)} min`}
                      </td>
                    </tr>
                  ))}
                  {quadro.ritmo.length === 0 && (
                    <tr><td colSpan={5} className="cst-sub">Nessuna generazione conclusa da misurare.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="cst-nota">
              La colonna che conta è <b>la più lenta</b>, non la mediana: è quella che decide quanto
              deve aspettare un batch prima di dichiarare finito il lavoro. «Genera tutto» aspettava
              quattro minuti mentre l&apos;immagine più lenta ne ha impiegati diciannove — e quelle
              scene arrivavano alla fase clip senza il frame, e venivano saltate in silenzio.
            </p>
          </div>
        </>
      )}

      {/* ── 5. Listino e riconciliazione ── */}
      {tab === "listino" && (
        <>
          <div className="panel">
            <h3>Il prezzo di un&apos;unità, e da quando</h3>
            <div className="cst-scroll">
              <table className="tbl cst-tbl">
                <thead>
                  <tr><th>Fornitore</th><th>Unità</th><th className="r">€</th><th className="r">Origine</th>
                    <th>Da</th><th>A</th><th>Fonte</th></tr>
                </thead>
                <tbody>
                  {quadro.listino.map((l) => (
                    <tr key={l.id}>
                      <td><b>{l.fornitore}</b></td>
                      <td>{l.unita}</td>
                      <td className="r cst-mono">{l.prezzo_eur.toFixed(6)}</td>
                      <td className="r cst-sub">
                        {l.prezzo_origine != null ? `${l.prezzo_origine} ${l.valuta_origine ?? ""} ÷ ${l.cambio ?? 1}` : "—"}
                      </td>
                      <td>{l.valid_from}</td>
                      <td>{l.valid_to ?? <span className="cst-ok">in corso</span>}</td>
                      <td className="cst-sub">{l.fonte ?? "—"}</td>
                    </tr>
                  ))}
                  {quadro.listino.length === 0 && (
                    <tr><td colSpan={7} className="cst-sub">Nessun prezzo dichiarato: ogni costo resta una stima.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="cst-form">
              <label><span>Fornitore</span>
                <input value={pz.fornitore} onChange={(e) => setPz({ ...pz, fornitore: e.target.value })} /></label>
              <label><span>Unità</span>
                <select value={pz.unita} onChange={(e) => setPz({ ...pz, unita: e.target.value })}>
                  <option value="credito">credito</option>
                  <option value="carattere">carattere</option>
                  <option value="secondo">secondo</option>
                </select></label>
              <label><span>Prezzo</span>
                <input value={pz.prezzo_origine} onChange={(e) => setPz({ ...pz, prezzo_origine: e.target.value })} placeholder="0,005" /></label>
              <label><span>Valuta</span>
                <input value={pz.valuta_origine} onChange={(e) => setPz({ ...pz, valuta_origine: e.target.value })} /></label>
              <label><span>Cambio</span>
                <input value={pz.cambio} onChange={(e) => setPz({ ...pz, cambio: e.target.value })} placeholder="1,10" /></label>
              <label><span>Vale da</span>
                <input type="date" value={pz.valid_from} onChange={(e) => setPz({ ...pz, valid_from: e.target.value })} /></label>
              <label className="cst-largo"><span>Dove l&apos;hai letto</span>
                <input value={pz.fonte} onChange={(e) => setPz({ ...pz, fonte: e.target.value })} placeholder="fattura KIE del 12/08" /></label>
              <button type="button" onClick={() => void salvaPrezzo()} disabled={busy}>Aggiungi prezzo</button>
            </div>
            <p className="cst-nota">
              Un prezzo nuovo non modifica quello vecchio: lo <b>affianca</b>, e chiude il precedente il
              giorno prima. È tutta la differenza fra avere una storia e riscriverla — il costo di marzo
              deve restare quello di marzo anche dopo un ritocco ad agosto.
            </p>
          </div>

          <div className="panel">
            <h3>Riconciliazione con la fattura</h3>
            <div className="cst-form">
              <label><span>Fornitore</span>
                <input value={ric.fornitore} onChange={(e) => setRic({ ...ric, fornitore: e.target.value })} /></label>
              <label><span>Dal</span>
                <input type="date" value={ric.da} onChange={(e) => setRic({ ...ric, da: e.target.value })} /></label>
              <label><span>Al</span>
                <input type="date" value={ric.a} onChange={(e) => setRic({ ...ric, a: e.target.value })} /></label>
              <label><span>Cambio</span>
                <input value={ric.cambio} onChange={(e) => setRic({ ...ric, cambio: e.target.value })} /></label>
              <label className="cst-pieno"><span>Le righe della fattura</span>
                <textarea rows={6} value={ric.testo} onChange={(e) => setRic({ ...ric, testo: e.target.value })}
                  placeholder={"task-id;importo\ntask-id;importo"} /></label>
              <button type="button" onClick={() => void lanciaRiconciliazione()} disabled={busy}>
                {busy ? "Confronto…" : "Confronta"}
              </button>
            </div>
            <p className="cst-nota">
              Si aggancia <b>riga per riga</b> sull&apos;id del task, non sul totale: due errori di segno
              opposto chiudono benissimo un totale, e la differenza fra «il conto torna» e «ogni
              generazione torna» è tutta lì. Le righe della fattura che non corrispondono a nessuna
              generazione registrata sono l&apos;informazione più utile del giro — sono spesa che esiste e
              che il sistema non sa di aver fatto.
            </p>

            {quadro.riconciliazioni.length > 0 && (
              <div className="cst-scroll">
                <table className="tbl cst-tbl">
                  <thead>
                    <tr><th>Periodo</th><th>Fornitore</th><th className="r">Fattura</th><th className="r">Nostro</th>
                      <th className="r">Scarto</th><th className="r">Agganciate</th><th>Esito</th></tr>
                  </thead>
                  <tbody>
                    {quadro.riconciliazioni.map((r) => (
                      <tr key={r.id}>
                        <td className="cst-sub">{r.periodo_da} → {r.periodo_a}</td>
                        <td>{r.fornitore}</td>
                        <td className="r">{eur(r.totale_fornitore_eur)}</td>
                        <td className="r">{eur(r.totale_interno_eur)}</td>
                        <td className={`r ${r.stato === "fuori_soglia" ? "cst-crit" : ""}`}>
                          {r.scarto_pct == null ? "—" : `${(r.scarto_pct * 100).toFixed(1)}%`}
                        </td>
                        <td className="r">{r.righe_agganciate}/{r.righe_fornitore}</td>
                        <td className={r.stato === "chiusa" ? "cst-ok" : r.stato === "fuori_soglia" ? "cst-crit" : "cst-sub"}>
                          {r.stato === "chiusa" ? "chiude" : r.stato === "fuori_soglia" ? "fuori soglia" : "aperta"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
