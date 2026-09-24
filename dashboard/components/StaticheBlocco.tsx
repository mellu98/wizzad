"use client";

// Le ad statiche in blocco.
//
// La pagina è costruita intorno al numero, perché il numero è la differenza
// fra questo e generare un'immagine: riferimenti × lingue × varianti. Prima di
// premere si vede quante immagini escono e quanto costano, e se il tetto di
// oggi non le regge lo dice — con quante ce ne starebbero, che è l'unica
// informazione che serve per decidere se spezzare il lotto.
//
// La logica è quella delle clip: si parte da un'ad che funziona, si tiene la
// sua struttura, si sostituisce tutto il resto col nostro. Qui però il testo
// va DENTRO l'immagine, ed è per questo che la lingua non è un dettaglio.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LINGUE } from "@/lib/lingue";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Rif = { id: number; url: string; op: string | null; source: string };
/** Come il sistema legge un'ad di partenza: la stessa forma che poi riusa. */
type Struttura = {
  layout?: string; visivo?: string; perche_funziona?: string;
  blocchi?: { ruolo: string; testo: string }[];
  prove_usate?: string[];
};
type Avatar = { id: number; name: string; refs: number };
type Stile = { id: string; nome: string; icon: string };
type Modello = { id: number; label: string; model_id: string; stima: number };
type Lotto = { id: number; nome: string; stato: string; lingue: string[]; varianti: number; stima: number | null; creato: string };
type Riga = {
  id: number; lotto: number; lingua: string; variante: number; stato: string;
  errore: string | null; url: string | null; ref: string;
  copy: { blocchi?: { ruolo: string; testo: string }[] } | null;
  esito: "tenuta" | "scartata" | null;
  rigenerataDa: number | null;
};

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);
const bandiera = (id: string) => LINGUE.find((l) => l.id === id)?.bandiera ?? "•";
const nomeL = (id: string) => LINGUE.find((l) => l.id === id)?.nome ?? id;

export default function StaticheBlocco({
  riferimenti, avatars, stili, modelli, lotti, righe, linguaCasa, residuo, tracciate = [],
}: {
  riferimenti: Rif[]; avatars: Avatar[]; stili: Stile[]; modelli: Modello[];
  lotti: Lotto[]; righe: Riga[]; linguaCasa: string; residuo: number;
  /** le ads seguite nel Brandtracker: riferimenti già scelti, spesso già letti */
  tracciate?: { url: string; titolo: string | null; letta: boolean }[];
}) {
  const router = useRouter();
  const t = useT();
  const [scelti, setScelti] = useState<number[]>([]);
  /** I riferimenti che non stanno in libreria: un'ad tracciata, o una appena
   *  incollata. Il lotto li accetta per URL — `asset_id` è una comodità, non
   *  un requisito. */
  const [esterni, setEsterni] = useState<string[]>([]);
  const [carico, setCarico] = useState(false);
  /** Cosa il sistema ha letto nell'ad di partenza: si guarda PRIMA di pagare
   *  venti immagini costruite su quella lettura. */
  const [letto, setLetto] = useState<{ url: string; struttura: Struttura; riusata: boolean } | null>(null);
  const [leggendo, setLeggendo] = useState(false);
  const [lingue, setLingue] = useState<string[]>([linguaCasa]);
  const [varianti, setVarianti] = useState(1);
  // Quanti ANGOLI diversi testare. È il moltiplicatore che rende un lotto un
  // test invece di venti copie: la struttura che funziona resta, cambia la leva.
  const [angoliN, setAngoliN] = useState(1);
  const [stile, setStile] = useState(stili[0]?.id ?? "");
  const [modello, setModello] = useState(modelli[0]?.model_id ?? "");
  const [avatar, setAvatar] = useState<number | "">("");
  const [formato, setFormato] = useState("4:5");
  const [prodotto, setProdotto] = useState(true);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, setInCorso] = useState<number | null>(null);
  const [aperto, setAperto] = useState<number | null>(lotti[0]?.id ?? null);
  // La decisione si vede subito: il giro al server è una conferma, non
  // l'istante in cui la griglia cambia. Un lotto da quaranta immagini si
  // giudica a raffica, e aspettare la rilettura a ogni clic lo rende inusabile.
  const [giudizi, setGiudizi] = useState<Record<number, "tenuta" | "scartata" | null>>({});
  const [revisione, setRevisione] = useState<string | null>(null);

  /** Tieni o scarta. Ripremere lo stesso verdetto lo toglie: un ripensamento
   *  deve costare un clic, non un giro dalla pagina. */
  async function giudica(ids: number[], esito: "tenuta" | "scartata" | null) {
    setGiudizi((g) => ({ ...g, ...Object.fromEntries(ids.map((i) => [i, esito])) }));
    const r = await fetch("/api/studio/statiche", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "giudica", ids, esito }),
    });
    const j = await leggiJson(r);
    if (!j.ok) { setErrore(j.error ?? "Il verdetto non è stato scritto"); router.refresh(); }
  }

  /** Rigenerare le scartate: le righe scartate restano dove sono — la storia
   *  dei tentativi è ciò che dice se il problema è il riferimento o il prompt. */
  async function rigenera(id: number) {
    setRevisione(null); setBusy(true);
    try {
      const r = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "rigenera_scartate", id }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErrore(j.error ?? "Non è ripartito"); return; }
      setRevisione(j.create ? `${j.create} da rifare: premi «Riprendi il lotto».` : (j.nota ?? null));
      router.refresh();
      if (j.create) await avanza(id);
    } finally { setBusy(false); }
  }

  /** Scaricare davvero, non aprire una scheda. Se il provider non lo permette
   *  si apre — e lo si dice, invece di far finta che sia andata. */
  async function scaricaTenute(L: Lotto, mie: Riga[]) {
    const da = mie.filter((r) => verdetto(r) === "tenuta" && r.url);
    if (da.length === 0) { setRevisione("Non hai ancora tenuto niente."); return; }
    setRevisione(`Scarico ${da.length}…`);
    let ok = 0, aperti = 0;
    for (const [i, r] of da.entries()) {
      const est = (r.url!.split("?")[0].split(".").pop() ?? "png").slice(0, 4);
      const nomeFile = `${L.nome.replace(/[^\w-]+/g, "-")}-${String(i + 1).padStart(2, "0")}-${r.lingua}.${est}`;
      try {
        const res = await fetch(r.url!);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        const obj = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = obj; a.download = nomeFile; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 4000);
        ok++;
      } catch { window.open(r.url!, "_blank", "noreferrer"); aperti++; }
    }
    setRevisione(aperti ? `${ok} scaricate, ${aperti} aperte in una scheda (il provider non lascia salvare).` : `${ok} scaricate.`);
  }

  /** Il verdetto che vale: quello appena dato in pagina, altrimenti il DB. */
  const verdetto = (r: Riga) => (r.id in giudizi ? giudizi[r.id] : r.esito);
  // La strada corta: una referenza, un numero, e parte tutto. Le impostazioni
  // buone ce le ha già il sistema (stile del brand, lingua di casa, formato
  // del feed): chiederle di nuovo a chi vuole solo «fammene dieci» è il modo
  // migliore per non fargliene fare nessuna.
  const [rapido, setRapido] = useState(false);
  const [quanteVuoi, setQuanteVuoi] = useState(6);
  const [rifRapido, setRifRapido] = useState<number | null>(null);
  const fermo = useRef(false);

  const unitario = modelli.find((m) => m.model_id === modello)?.stima ?? 0;
  /** La prima ad di partenza scelta: è quella su cui si guarda la lettura. */
  const primoScelto = esterni[0] ?? (scelti.length ? riferimenti.find((r) => r.id === scelti[0])?.url ?? null : null);
  const quante = (scelti.length + esterni.length) * Math.max(lingue.length, 1) * varianti * Math.max(angoliN, 1);
  const costo = Number((unitario * quante).toFixed(2));
  const capiente = costo <= residuo;
  const ciStanno = unitario > 0 ? Math.floor(residuo / unitario) : quante;

  const tocca = <T,>(lista: T[], v: T): T[] =>
    lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v];

  /**
   * Il giro del lotto. Ogni chiamata avvia poche immagini e chiude quelle
   * finite: si continua finché non resta niente in coda. Chiudere la scheda
   * mette in pausa — non rompe niente, le righe restano dove sono e il lotto
   * riparte da qui.
   */
  async function avanza(id: number) {
    setInCorso(id); fermo.current = false;
    for (let giro = 0; giro < 200 && !fermo.current; giro += 1) {
      const r = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "avanza", id }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErrore(j.error ?? "Il lotto si è fermato"); break; }
      router.refresh();
      if (j.finito) break;
      await new Promise((res) => setTimeout(res, 6000));
    }
    setInCorso(null);
  }

  useEffect(() => () => { fermo.current = true; }, []);

  /** La struttura di un riferimento: gratis se qualcuno l'ha già letta. */
  async function leggiStruttura(url: string) {
    setLeggendo(true); setErrore(null); setLetto(null);
    try {
      const j = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "struttura", url }),
      }).then(leggiJson);
      if (!j.ok) throw new Error(j.error);
      setLetto({ url, struttura: j.struttura, riusata: !!j.riusata });
    } catch (e) {
      setErrore("Non l'ho letta: " + (e as Error).message);
    } finally { setLeggendo(false); }
  }

  /**
   * Un'ad di partenza caricata o incollata.
   *
   * Passa dallo storage con un URL firmato — le funzioni serverless hanno un
   * tetto di pochi MB e uno screenshot lo supera — e viene REGISTRATA in
   * libreria: così la ritrovi domani invece di ricaricarla.
   */
  async function caricaRif(file: File) {
    setCarico(true); setErrore(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name || "ad.png", content_type: file.type }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "image/png" }, body: file });
      if (!put.ok) throw new Error(`caricamento fallito (${put.status})`);
      const reg = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "registra_libreria", path: firma.path }),
      }));
      if (!reg.ok) throw new Error(reg.error);
      setEsterni((x) => [...new Set([...x, String(reg.url)])]);
      router.refresh();
    } catch (e) {
      setErrore("Ad non caricata: " + (e as Error).message);
    } finally { setCarico(false); }
  }

  /** Una referenza, N angoli, il resto dai default: il lotto parte e basta. */
  async function lanciaRapido() {
    if (!rifRapido || busy) return;
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "crea",
          nome: `Blocco da referenza · ${new Date().toLocaleDateString("it-IT")}`,
          riferimenti: [{ asset_id: rifRapido, url: riferimenti.find((x) => x.id === rifRapido)?.url }],
          lingue: [linguaCasa], varianti: 1, angoli: quanteVuoi,
          stile: stili[0]?.id ?? "", modello: modelli[0]?.model_id ?? "", formato: "4:5",
          avatar_id: null, angolo: "", brief: "", prodotto: true,
        }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErrore(j.error ?? "Lotto non creato"); return; }
      setRapido(false); setRifRapido(null);
      setAperto(j.id);
      router.refresh();
      avanza(j.id);
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  async function lancia() {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "crea",
          nome: nome.trim() || `Statiche ${new Date().toLocaleDateString("it-IT")}`,
          riferimenti: [
            ...scelti.map((id) => ({ asset_id: id, url: riferimenti.find((x) => x.id === id)?.url })),
            ...esterni.map((url) => ({ asset_id: null, url })),
          ],
          lingue, varianti, angoli: angoliN, stile, modello, formato,
          avatar_id: avatar || null, angolo, brief, prodotto,
        }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErrore(j.error ?? "Lotto non creato"); return; }
      setScelti([]); setNome("");
      setAperto(j.id);
      router.refresh();
      avanza(j.id);
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  const costoRapido = Number((unitario * quanteVuoi).toFixed(2));

  return (
    <div className="stb">
      {/* ── La strada corta: un bottone, come sulla home ── */}
      <button className="st-banner stb-banner" type="button" onClick={() => setRapido((v) => !v)}>
        <span className="st-banner-ic">▦</span>
        <span className="st-banner-t">
          <b>{t("Crea in blocco da una referenza")}</b>
          <em>{t("Scegli un'ad che funziona e dì quante ne vuoi: gli angoli li trova l'AI dalla tua Bibbia, uno diverso per ogni immagine")}</em>
        </span>
      </button>

      {rapido && (
        <div className="stb-rapido">
          <div className="stb-rapido-t">
            <b>{t("1. Da quale ad si parte")}</b>
            <span>{t("una sola: è la struttura che si riusa")}</span>
          </div>
          <div className="stb-rapido-rif">
            {riferimenti.slice(0, 14).map((r) => (
              <button key={r.id} type="button" className={rifRapido === r.id ? "on" : ""}
                onClick={() => setRifRapido(r.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.url} alt="" loading="lazy" />
              </button>
            ))}
            {riferimenti.length === 0 && <p className="stb-vuoto">{t("Nessuna ad in libreria: caricane una qui sotto, nel percorso completo.")}</p>}
          </div>

          <div className="stb-rapido-n">
            <b>{t("2. Quante ne vuoi")}</b>
            <div className="stb-quante">
              {[3, 6, 8, 10, 12].map((n) => (
                <button key={n} type="button" className={quanteVuoi === n ? "on" : ""} onClick={() => setQuanteVuoi(n)}>{n}</button>
              ))}
            </div>
            <em>{t("una per angolo — se la Bibbia non ne regge tanti, ne escono meno invece di ripetersi")}</em>
          </div>

          <div className="stb-rapido-via">
            <span>{quanteVuoi} {t("immagini")} · <b>{eur(costoRapido)}</b> · {t("restano")} {eur(residuo)} {t("oggi")}</span>
            <button className="lp2-cta" type="button"
              disabled={!rifRapido || busy || costoRapido > residuo || !modelli.length}
              onClick={() => void lanciaRapido()}>
              {busy ? "…" : `✦ ${t("Crea le")} ${quanteVuoi} ${t("statiche")}`}
            </button>
          </div>
          {costoRapido > residuo && (
            <p className="stb-vuoto">{t("Il tetto di oggi non le regge: scendi di numero o alzalo in Motori e budget.")}</p>
          )}
          {errore && <div className="mk-errore">{errore}</div>}
        </div>
      )}
      <div className="stb-hero">
        <h1>{t("Statiche in blocco")}</h1>
        <p>
          {t("Parti dalle ad che già funzionano: il sistema legge come sono costruite, riscrive il testo per il tuo prodotto in ogni lingua che scegli, e rifà l'immagine col tuo stile e il tuo volto. La struttura si legge una volta per riferimento — il copy si riscrive per ogni lingua, perché un hook tradotto non aggancia.")}
        </p>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      {/* ── 1. Da cosa si parte ── */}
      <section className="stb-sez">
        <div className="stb-h">
          <h2><span className="stb-num">1</span> {t("Le ad di partenza")}</h2>
          <span className="tk-muted">{scelti.length} / {riferimenti.length}</span>
        </div>
        {/* Incolla o carica: un'ad che hai visto nel feed non sta in libreria,
            e chiederle un posto in libreria prima di poterla usare è un giro
            in più per il gesto più comune. Chi carica la ritrova comunque
            fra i riferimenti la volta dopo. */}
        <div className="stb-incolla" onPaste={(e) => {
          const img = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
          const f = img?.getAsFile();
          if (f) { e.preventDefault(); void caricaRif(f); }
        }}>
          <input placeholder={t("Incolla qui uno screenshot (Ctrl+V), o il link di un'immagine")}
            onPaste={(e) => {
              const testo = e.clipboardData.getData("text").trim();
              if (testo.startsWith("http")) { e.preventDefault(); setEsterni((x) => [...new Set([...x, testo])]); }
            }} readOnly value="" />
          <label className="skl-ghost">
            {carico ? "…" : t("Carica un'ad")}
            <input type="file" accept="image/*" hidden disabled={carico}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaRif(f); e.target.value = ""; }} />
          </label>
        </div>

        {esterni.length > 0 && (
          <div className="stb-rif">
            {esterni.map((u) => (
              <button key={u} type="button" className="stb-card on"
                title={t("Togli questo riferimento")}
                onClick={() => setEsterni((x) => x.filter((y) => y !== u))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" loading="lazy" />
                <span className="stb-tick">✓</span>
                <span className="stb-op">{t("incollata")}</span>
              </button>
            ))}
          </div>
        )}

        {/* Le ads che segui: le hai già scelte una volta, e di molte la
            struttura è già stata letta — usarle qui non ripaga lo sguardo. */}
        {tracciate.length > 0 && (
          <>
            <p className="stb-nota">
              <b>{t("Dal Brandtracker")}</b> — {t("le ads che segui. Quelle già studiate non ripagano la lettura: la struttura letta lì viene riusata qui.")}
            </p>
            <div className="stb-rif">
              {tracciate.map((a) => {
                const on = esterni.includes(a.url);
                return (
                  <button key={a.url} type="button" className={`stb-card${on ? " on" : ""}`}
                    title={a.titolo ?? ""}
                    onClick={() => setEsterni((x) => on ? x.filter((y) => y !== a.url) : [...x, a.url])}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt="" loading="lazy" />
                    <span className="stb-tick">{on ? "✓" : ""}</span>
                    {a.letta && <span className="stb-op">{t("già letta")}</span>}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {riferimenti.length === 0 ? (
          <p className="tk-muted">
            {t("La libreria è vuota: incolla o carica qui sopra l'ad da cui partire. Tutto ciò che entra come immagine può fare da partenza.")}
          </p>
        ) : (
          <div className="stb-rif">
            {riferimenti.map((r) => (
              <button key={r.id} type="button"
                className={`stb-card${scelti.includes(r.id) ? " on" : ""}`}
                onClick={() => setScelti(tocca(scelti, r.id))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.url} alt="" loading="lazy" />
                <span className="stb-tick">{scelti.includes(r.id) ? "✓" : ""}</span>
                {r.op && <span className="stb-op">{r.op}</span>}
              </button>
            ))}
          </div>
        )}
        {/* Prima di pagare venti immagini costruite su una lettura, si guarda
            la lettura. Se qualcuno l'ha già fatta — nel Brandtracker o in un
            lotto precedente — non si ripaga, e lo dice. */}
        {(primoScelto || letto) && (
          <div className="stb-lettura">
            <div className="stb-lettura-h">
              <button className="skl-ghost" type="button" disabled={leggendo || !primoScelto}
                onClick={() => primoScelto && leggiStruttura(primoScelto)}>
                {leggendo ? "…" : letto ? t("Rileggi") : t("Cosa ci ha capito?")}
              </button>
              <span className="tk-muted">
                {letto
                  ? letto.riusata
                    ? t("Letta in precedenza: non l'ho ripagata.")
                    : t("Letta adesso. Resta salvata: il lotto non la ripagherà.")
                  : t("Guarda come ha letto la prima ad di partenza, prima di lanciare il lotto.")}
              </span>
            </div>
            {letto && (
              <div className="stb-lettura-c">
                {letto.struttura.layout && <p><b>{t("Come è composta")}</b> {letto.struttura.layout}</p>}
                {letto.struttura.visivo && <p><b>{t("Cosa si vede")}</b> {letto.struttura.visivo}</p>}
                {(letto.struttura.blocchi ?? []).length > 0 && (
                  <ul>
                    {(letto.struttura.blocchi ?? []).map((b, i) => (
                      <li key={i}><i>{b.ruolo}</i> {b.testo}</li>
                    ))}
                  </ul>
                )}
                {letto.struttura.perche_funziona && <p className="stb-perche">{letto.struttura.perche_funziona}</p>}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── 2. In quante lingue ── */}
      <section className="stb-sez">
        <div className="stb-h">
          <h2><span className="stb-num">2</span> {t("In quali mercati")}</h2>
          <span className="tk-muted">{t("il testo finisce dentro l'immagine: la lingua non è un dettaglio")}</span>
        </div>
        <div className="stb-lingue">
          {LINGUE.map((l) => (
            <button key={l.id} type="button"
              className={`stb-ling${lingue.includes(l.id) ? " on" : ""}`}
              onClick={() => setLingue(tocca(lingue, l.id))}>
              <span>{l.bandiera}</span> {l.nome}
              {l.id === linguaCasa && <em> {t("· di casa")}</em>}
            </button>
          ))}
        </div>
      </section>

      {/* ── 3. Come le facciamo ── */}
      <section className="stb-sez">
        <div className="stb-h"><h2><span className="stb-num">3</span> {t("Come escono")}</h2></div>
        <div className="stb-form">
          <label><span>{t("Nome del lotto")}</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Statiche inverno · angolo rumore" />
          </label>
          <label><span>{t("Stile")}</span>
            <select value={stile} onChange={(e) => setStile(e.target.value)}>
              {stili.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
            </select>
          </label>
          <label><span>{t("Volto")}</span>
            <select value={avatar} onChange={(e) => setAvatar(e.target.value ? Number(e.target.value) : "")}>
              <option value="">{t("— nessuno")}</option>
              {avatars.map((a) => (
                <option key={a.id} value={a.id} disabled={a.refs === 0}>
                  {a.name}{a.refs === 0 ? ` ${t("(senza foto)")}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label><span>{t("Motore")}</span>
            <select value={modello} onChange={(e) => setModello(e.target.value)}>
              {modelli.map((m) => <option key={m.id} value={m.model_id}>{m.label} · {eur(m.stima)}</option>)}
            </select>
            <em className="stb-nota">
              {t("Su una statica il testo è dentro l'immagine: il primo della lista è il motore che scrive meglio. Per tenere un volto, Nano Banana resta più fedele.")}
            </em>
          </label>
          <label><span>{t("Formato")}</span>
            <select value={formato} onChange={(e) => setFormato(e.target.value)}>
              <option value="4:5">{t("4:5 — feed")}</option>
              <option value="1:1">{t("1:1 — quadrata")}</option>
              <option value="9:16">{t("9:16 — storie")}</option>
              <option value="16:9">{t("16:9 — orizzontale")}</option>
            </select>
          </label>
          <label><span>{t("Varianti per lingua")}</span>
            <select value={varianti} onChange={(e) => setVarianti(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label><span>{t("Angoli diversi")}</span>
            <select value={angoliN} onChange={(e) => setAngoliN(Number(e.target.value))}>
              <option value={1}>{t("1 — solo il mio")}</option>
              {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n} {t("angoli dall'AI")}</option>)}
            </select>
          </label>
          <label className="stb-largo">
            <span>{angoliN > 1 ? t("Angolo di partenza — l'AI ne trova altri diversi") : t("Angolo — cosa deve far leva")}</span>
            <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
              placeholder="dorme di là, ma tu non dormi" />
            {angoliN > 1 && (
              <em className="stb-aiuto">
                {t("Gli angoli li pesca dalla tua Bibbia (avatar, pain points, benefici): ognuno attacca da una leva diversa, e quello che scrivi qui fa da primo e dà il tono. Se la Bibbia non ne regge tanti, ne fa meno invece di ripetersi.")}
              </em>
            )}
          </label>
          <label className="stb-largo"><span>{t("Brief — cosa NON deve mancare")}</span>
            <textarea rows={2} value={brief} onChange={(e) => setBrief(e.target.value)}
              placeholder="pagamento alla consegna, spedizione in 48h" />
          </label>
          <label className="stb-inline">
            <input type="checkbox" checked={prodotto} onChange={(e) => setProdotto(e.target.checked)} />
            <span>{t("Il prodotto compare nell'immagine")}</span>
          </label>
        </div>
      </section>

      {/* ── Il conto, prima di premere ── */}
      <div className={`stb-conto${capiente ? "" : " ko"}`}>
        <div className="stb-conto-n">
          <b>{quante}</b>
          <em>{scelti.length + esterni.length} riferimenti × {Math.max(lingue.length, 1)} lingue{angoliN > 1 ? ` × ${angoliN} ${t("angoli")}` : ""} × {varianti}</em>
        </div>
        <div className="stb-conto-e">
          <b>{eur(costo)}</b>
          <em>{eur(unitario)} a immagine · restano {eur(residuo)} oggi</em>
        </div>
        <div className="stb-conto-msg">
          {!quante
            ? t("Scegli almeno un'ad di partenza.")
            : capiente
              ? t("Il tetto di oggi lo regge. Le immagini partono a gruppi e il lotto si può fermare e riprendere.")
              : `Il tetto di oggi ne regge ${ciStanno}. Togli riferimenti o lingue, oppure alza il tetto in Motori e budget.`}
        </div>
        <button className="lp2-cta" disabled={!quante || !capiente || busy || !modello} onClick={lancia}>
          {busy ? "…" : t("Lancia il lotto")}
        </button>
      </div>

      {/* ── I lotti ── */}
      {lotti.map((L) => {
        const mie = righe.filter((r) => r.lotto === L.id);
        const fatte = mie.filter((r) => r.stato === "fatta").length;
        const errate = mie.filter((r) => r.stato === "errore").length;
        const tenute = mie.filter((r) => verdetto(r) === "tenuta").length;
        const scartate = mie.filter((r) => verdetto(r) === "scartata").length;
        const daDecidere = mie.filter((r) => r.stato === "fatta" && !verdetto(r)).length;
        const su = aperto === L.id;
        return (
          <section className="stb-lotto" key={L.id}>
            <button className="stb-lotto-h" onClick={() => setAperto(su ? null : L.id)}>
              <b>{L.nome}</b>
              <span className="stb-flags">{L.lingue.map((l) => <span key={l}>{bandiera(l)}</span>)}</span>
              <span className="tk-muted">
                {fatte}/{mie.length} fatte{errate ? ` · ${errate} in errore` : ""}
                {L.stima !== null ? ` · stimato ${eur(L.stima)}` : ""}
              </span>
              <span className={`stb-stato ${L.stato}`}>{L.stato === "finito" ? t("finito") : t("in corso")}</span>
            </button>

            {su && (
              <>
                <div className="stb-barra">
                  <span style={{ width: `${mie.length ? (fatte / mie.length) * 100 : 0}%` }} />
                </div>
                {L.stato !== "finito" && (
                  <div className="stb-riprendi">
                    <button className="skl-ghost" disabled={inCorso === L.id} onClick={() => avanza(L.id)}>
                      {inCorso === L.id ? t("Sta lavorando…") : t("Riprendi il lotto")}
                    </button>
                    <span className="tk-muted">
                      {t("Chiudere la pagina mette in pausa: le righe restano, e riprende da dove era.")}
                    </span>
                  </div>
                )}
                {/* ── La revisione ──
                    Un lotto non finisce quando le immagini escono: finisce
                    quando hai deciso quali valgono. Da qui si rifà SOLO lo
                    scarto e si consegna SOLO il tenuto — un lotto giudicato a
                    metà lo dichiara invece di far finta di essere pronto. */}
                {fatte > 0 && (
                  <div className="stb-rev">
                    <span className="stb-rev-n">
                      <b className="tenuta">{tenute}</b> {t("tenute")} ·
                      {" "}<b className="scartata">{scartate}</b> {t("scartate")}
                      {daDecidere ? ` · ${daDecidere} ${t("ancora da decidere")}` : ""}
                    </span>
                    <button className="skl-ghost" disabled={busy || !scartate}
                      onClick={() => rigenera(L.id)}>
                      {t("Rifai le scartate")}
                    </button>
                    <button className="skl-ghost" disabled={!tenute}
                      onClick={() => scaricaTenute(L, mie)}>
                      {t("Scarica le tenute")}
                    </button>
                    {daDecidere > 0 && (
                      <button className="stb-rev-tutte"
                        onClick={() => giudica(mie.filter((r) => r.stato === "fatta" && !verdetto(r)).map((r) => r.id), "tenuta")}>
                        {t("Tieni tutte le indecise")}
                      </button>
                    )}
                  </div>
                )}
                {revisione && <div className="stb-rev-msg">{revisione}</div>}

                <div className="stb-esiti">
                  {mie.map((r) => {
                    const v = verdetto(r);
                    return (
                    <div className={`stb-esito ${r.stato} ${v ?? ""}`} key={r.id}>
                      {r.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a href={r.url} target="_blank" rel="noreferrer"><img src={r.url} alt="" loading="lazy" /></a>
                      ) : (
                        <div className="stb-vuota">
                          {r.stato === "errore" ? "✕" : r.stato === "in_corso" ? "…" : "·"}
                        </div>
                      )}
                      {r.stato === "fatta" && (
                        <div className="stb-giudizio">
                          <button className={v === "tenuta" ? "on" : ""} title={t("Tieni")}
                            onClick={() => giudica([r.id], v === "tenuta" ? null : "tenuta")}>✓</button>
                          <button className={v === "scartata" ? "on scarto" : ""} title={t("Scarta")}
                            onClick={() => giudica([r.id], v === "scartata" ? null : "scartata")}>✕</button>
                        </div>
                      )}
                      <div className="stb-esito-p">
                        <b>
                          {bandiera(r.lingua)} {nomeL(r.lingua)}{L.varianti > 1 ? ` · v${r.variante}` : ""}
                          {r.rigenerataDa ? <span className="stb-rifatta">{t("rifatta")}</span> : null}
                        </b>
                        {r.errore
                          ? <em className="tk-bad">{r.errore}</em>
                          : <em>{r.copy?.blocchi?.[0]?.testo ?? "—"}</em>}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
