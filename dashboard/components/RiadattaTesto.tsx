"use client";

// Riadatta: un testo che esiste diventa il copione del TUO prodotto.
//
// Il flusso ha tre momenti e la pagina li mostra in quest'ordine:
//  1. cosa porti (testo, video o link) e DA DOVE viene — l'origine decide
//     cosa si può portare via, quindi si chiede prima di scrivere;
//  2. il copione, modificabile, coi controlli che si ricalcolano mentre lo
//     correggi (numeri del concorrente, testo copiato, durata);
//  3. dove va adesso: un'ad, una VSL lunga, o la Bibbia se mancano dati.
//
// Finché un controllo blocca, il bottone per farne un'ad resta spento e dice
// perché: un claim che non puoi sostenere è un claim che non puoi mandare in
// onda, e una volta girato costa trenta clip toglierlo.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { leggiJson } from "@/lib/leggi-json";
import { caricaFile } from "@/lib/carica-file";
import { lasciaCopione, prendiCopione } from "@/lib/passamano";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { ORIGINI, FORMATI, controlla, controllaPonti, type Origine, type Formato, type Ponte } from "@/lib/studio/riadatta";

type Esito = {
  originale: string; copione: string; trascritto: boolean;
  lettura: Record<string, string>; cambiato: string[];
  numeri_nostri: string[]; lingua: string; bibbia_vuota: boolean;
  /** null per un testo nostro: non c'è niente da trasportare */
  ponti: Ponte[] | null;
};

const VOCI_LETTURA: [string, string][] = [
  ["formato", "Formato"], ["angolo", "Angolo"], ["consapevolezza", "A chi parla"],
  ["apertura", "L'apertura"], ["prove", "Le prove"], ["obiezioni", "Obiezioni che chiude"],
];

export default function RiadattaTesto() {
  const router = useRouter();
  const [fonte, setFonte] = useState<"testo" | "video" | "link">("testo");
  const [testo, setTesto] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [origine, setOrigine] = useState<Origine>("diretto");
  const [formato, setFormato] = useState<Formato>("vsl");
  const [differenza, setDifferenza] = useState("");
  // Vuota = la lingua del brand. Si sceglie qui perché un'ad da rifare
  // spesso è per un mercato diverso da quello di casa.
  const [linguaScelta, setLinguaScelta] = useState("");
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [copione, setCopione] = useState("");

  // Il testo passato da «Trascrivi» o dalla home arriva già incollato; un
  // link incollato nella home arriva nell'indirizzo (`?link=`).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // Dalla home (un'ad del Brandtracker): la relazione decide cosa si porta via.
    const o = q.get("origine");
    if (o && ORIGINI.some((x) => x.id === o)) setOrigine(o as Origine);
    const l = q.get("link");
    if (l && /^https:\/\//i.test(l)) { setLink(l); setFonte("link"); return; }
    const p = prendiCopione();
    if (p) { setTesto(p.testo); setFonte("testo"); }
  }, []);

  const controllo = useMemo(() => esito ? controlla({
    originale: esito.originale, copione, origine, formato,
    numeriNostri: esito.numeri_nostri, lingua: esito.lingua, ponti: esito.ponti,
  }) : null, [esito, copione, origine, formato]);
  const contoPonti = useMemo(() => esito?.ponti ? controllaPonti(esito.ponti) : null, [esito]);

  const pronto = !fase && (
    fonte === "testo" ? testo.trim().length > 20 : fonte === "video" ? !!file : /^https:\/\/\S+$/i.test(link.trim())
  );

  async function riadatta() {
    setErr(null);
    let corpo: Record<string, unknown> = { origine, formato, differenza: differenza.trim() || undefined, lingua: linguaScelta || undefined };
    if (fonte === "testo") corpo = { ...corpo, testo };
    if (fonte === "link") corpo = { ...corpo, link: link.trim() };
    if (fonte === "video") {
      if (!file) return;
      setFase("Carico il video…");
      const up = await caricaFile(file);
      if (!up.ok) { setErr(`Caricamento non riuscito: ${up.error}`); setFase(null); return; }
      corpo = { ...corpo, url: up.url };
    }
    setFase(fonte === "testo" ? "Riscrivo per il tuo prodotto…" : "Trascrivo e riscrivo per il tuo prodotto…");
    const r = await leggiJson(await fetch("/api/studio/riadatta", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    }));
    setFase(null);
    if (!r.ok) { setErr(r.error); return; }
    setEsito(r as Esito);
    setCopione(r.copione);
  }

  function prosegui(dove: "ad" | "lungo") {
    lasciaCopione(copione, "riadatta");
    router.push(dove === "ad" ? "/studio/nuovo/auto" : "/studio/nuovo/lungo");
  }

  const o = ORIGINI.find((x) => x.id === origine)!;
  const f = FORMATI.find((x) => x.id === formato)!;
  const bloccato = (controllo?.blocchi.length ?? 0) > 0;

  return (
    <div className="stm-corpo">
      <section className="strum-card">
        <span className="stm-passo">1 · Da cosa parti</span>
        <div className="stm-segmenti" role="tablist" aria-label="Da cosa parti">
          {([["testo", "Incolla il testo"], ["video", "Carica il video"], ["link", "Incolla un link"]] as const).map(([id, l]) => (
            <button key={id} type="button" role="tab" aria-selected={fonte === id} className={fonte === id ? "on" : ""} onClick={() => setFonte(id)}>{l}</button>
          ))}
        </div>
        {fonte === "testo" && (
          <textarea rows={8} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Il copy dell'ad, il post, il copione del video…" aria-label="Testo di partenza" />
        )}
        {fonte === "video" && (
          <label className="stm-drop">
            <input type="file" accept="video/*,audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <span>{file ? file.name : "Scegli il video: prima si trascrive, poi si riscrive"}</span>
          </label>
        )}
        {fonte === "link" && (
          <input className="stm-input" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.tiktok.com/… oppure https://www.youtube.com/…" aria-label="Link del video" />
        )}

        <span className="stm-passo">2 · Di chi è</span>
        <div className="stm-scelte" role="radiogroup" aria-label="Origine">
          {ORIGINI.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={origine === x.id} className={`stm-chip ${origine === x.id ? "on" : ""}`} onClick={() => setOrigine(x.id)}>{x.nome}</button>
          ))}
        </div>
        <p className="pgd-nota">{o.aiuto}</p>

        <span className="stm-passo">3 · Cosa vuoi ottenere</span>
        <div className="stm-scelte" role="radiogroup" aria-label="Formato">
          {FORMATI.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={formato === x.id} className={`stm-chip ${formato === x.id ? "on" : ""}`} onClick={() => setFormato(x.id)}>{x.nome}</button>
          ))}
        </div>
        <p className="pgd-nota">{f.aiuto}</p>

        <label className="stm-etichetta" htmlFor="rd-lingua">In che lingua lo scrivo</label>
        <select id="rd-lingua" className="stm-input" value={linguaScelta} onChange={(e) => setLinguaScelta(e.target.value)}>
          <option value="">La lingua del brand (impostazioni)</option>
          {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
        </select>

        {origine === "diretto" && (
          <>
            <label className="stm-etichetta" htmlFor="rd-diff">In cosa sei diverso da lui <span className="pgd-nota">(facoltativo, ma decide tutto)</span></label>
            <input id="rd-diff" className="stm-input" value={differenza} onChange={(e) => setDifferenza(e.target.value)} maxLength={400}
              placeholder="Es. il suo è in gel e va rifatto ogni notte, il nostro dura un anno" />
          </>
        )}

        <div className="strum-riga">
          <button className="btn primary" type="button" disabled={!pronto} onClick={() => void riadatta()}>{fase ? "Lavoro…" : esito ? "Rifai la riscrittura" : "Riadatta per il mio prodotto"}</button>
          {fase && <span className="pgd-nota" role="status">{fase}</span>}
        </div>
        {err && <p className="pgd-warn" role="alert">{err}</p>}
      </section>

      {esito && controllo && (
        <section className="strum-card">
          <div className="stm-riga-titolo">
            <h3 className="stm-sotto">Il tuo copione</h3>
            <span className="stm-meta">
              <span>{controllo.parole} parole</span>
              <span>≈ {Math.round(controllo.secondi)} secondi</span>
              <span>in {nomeLingua(esito.lingua)}</span>
              {esito.trascritto && <span>dal video trascritto</span>}
            </span>
          </div>
          {esito.bibbia_vuota && (
            <p className="stm-avviso">La Bibbia del brand è vuota: il copione tiene la struttura, ma i dati del prodotto sono buchi da riempire. <Link href="/bibbia">Compila la Bibbia →</Link></p>
          )}
          {controllo.blocchi.map((b) => <p key={b} className="stm-blocco" role="alert">{b}</p>)}
          {controllo.avvisi.map((a) => <p key={a} className="stm-avviso">{a}</p>)}

          {/* Il ponte si MOSTRA, aperto: è la risposta a «perché questa frase
              vale per il mio prodotto?», e una riga falsa si vede qui prima
              di vederla girata. */}
          {esito.ponti && esito.ponti.length > 0 && contoPonti && (
            <details className="stm-ponti" open>
              <summary>
                Come l&apos;ho portato sul tuo prodotto
                <span className="stm-meta">
                  <span>{contoPonti.reggono} reggono</span>
                  {contoPonti.adattati > 0 && <span>{contoPonti.adattati} adattati</span>}
                  {contoPonti.scartati > 0 && <span>{contoPonti.scartati} scartati</span>}
                </span>
              </summary>
              <ol className="stm-ponti-lista">
                {esito.ponti.map((p, i) => (
                  <li key={i} className={`stm-ponte ${p.esito}`}>
                    <span className="stm-ponte-ruolo">{p.ruolo || "passaggio"} · <em>{p.esito}</em></span>
                    <span className="stm-ponte-da"><b>L&apos;originale dice</b> {p.originale}</span>
                    {p.esito !== "scartato"
                      ? <span className="stm-ponte-a"><b>Per te diventa</b> {p.nostro || "—"}</span>
                      : null}
                    {p.perche && <span className="stm-ponte-perche"><b>{p.esito === "scartato" ? "Perché resta fuori" : "Perché regge"}</b> {p.perche}</span>}
                  </li>
                ))}
              </ol>
            </details>
          )}

          <textarea rows={16} value={copione} onChange={(e) => setCopione(e.target.value)} aria-label="Copione riadattato" />
          <p className="pgd-nota">Correggi qui: i controlli si rifanno mentre scrivi. Una battuta per riga; le indicazioni visive fra parentesi.</p>

          {controllo.mancanze.length > 0 && (
            <div className="stm-mancanze">
              <b>Cosa manca alla Bibbia perché regga</b>
              <ul>{controllo.mancanze.map((m) => <li key={m}>{m}</li>)}</ul>
              <Link href="/bibbia">Aggiungilo alla Bibbia →</Link>
            </div>
          )}

          <div className="stm-prosegui">
            <b>E adesso?</b>
            <button className="btn primary" type="button" disabled={bloccato} onClick={() => prosegui("ad")}
              title={bloccato ? "Prima risolvi i punti in rosso" : undefined}>Fanne un&apos;ad →</button>
            {formato === "vsl" && (
              <button className="btn" type="button" disabled={bloccato} onClick={() => prosegui("lungo")}>Fanne una VSL con un presentatore →</button>
            )}
            <button className="btn ghost" type="button" onClick={() => void navigator.clipboard.writeText(copione)}>Copia</button>
            {bloccato && <span className="pgd-nota">Prima risolvi i punti in rosso: sono cose che non puoi mandare in onda.</span>}
          </div>

          <details className="stm-dettagli">
            <summary>Come era costruito l&apos;originale, e cosa ho cambiato</summary>
            <dl className="stm-lettura">
              {VOCI_LETTURA.filter(([k]) => esito.lettura[k]).map(([k, l]) => (
                <div key={k}><dt>{l}</dt><dd>{esito.lettura[k]}</dd></div>
              ))}
            </dl>
            {esito.cambiato.length > 0 && <ul className="strum-lista">{esito.cambiato.map((c) => <li key={c}>{c}</li>)}</ul>}
          </details>
        </section>
      )}
    </div>
  );
}
