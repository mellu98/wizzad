"use client";

// Traduci una creative: video in una lingua → la stessa ad in un'altra.
//
// Due uscite, e la differenza si vede al primo fotogramma:
//
//  - **Rifalla con il tuo girato** (la predefinita): l'originale diventa la
//    scheda di montaggio — inquadrature, tempi, dove stanno titolo, parole e
//    sottotitoli, di che colore — e si ricostruisce con le clip pulite della
//    libreria, la voce in una presa sola e le scritte rifatte nello stesso
//    stile. È il «dopo» del prima/dopo Koprez → Kompress;
//  - **Doppia sopra l'originale**: il video del concorrente così com'è, la
//    sua voce spenta, i suoi sottotitoli coperti. Serve a studiarla; resta il
//    suo formato e tutto quello che c'è inciso.
//
// Il caro è l'ultimo passo in entrambe, e ogni passo prima mostra cosa ha
// capito.

import { useEffect, useMemo, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";
import { fotogrammiDa, differenzeFotogrammi, affinaTagli } from "@/lib/fotogrammi";
import { tagliDaDifferenze, finestreDaTagli, istanteDaGuardare, testiDaTradurre, type Finestra, type LetturaInquadratura } from "@/lib/studio/rifacimento";

type Blocco = { da: number; a: number; testo: string; silenzioDopo: number };
type Tenuta = { parole: number; capienza: number; sforo: number; secondiMancanti: number; rimedio: string; accelerazione: number };
type VoceT = { blocco: Blocco; tradotto: string; tenuta: Tenuta };
type Piano = { blocchi: number; parlato: number; daSistemare: number; bloccanti: number; avvisi: string[] };
type Lingua = { id: string; nome: string; bandiera: string };
type VoceEL = { voice_id: string; name: string };
type Sezione = { nome: string; blocchi: [number, number]; da: number; a: number; lavoro: string; ritmo: string | null };
type Scomposizione = { angolo: string; perche_ordine: string; sezioni: Sezione[]; avvisi: string[] };
type Modo = "fascia" | "sostituisci" | "niente";
type Lettura = { regione: { da: number; a: number }; animato: boolean; suFondo: boolean; coloreFondo: string | null; coloreTesto: string | null } | null;
type Copertura = { modo: Modo | "impossibile"; perche: string; costoFotogramma?: number };
type Clip = { id: number; url: string; titolo: string | null; durata: number | null; codice: string };
type VocePianoInq = { i: number; esito: "riuso" | "manca"; media?: Clip; alternative: Clip[]; punteggio?: number; motivo?: string };
type Uscita = "rifai" | "doppia";

async function post(body: unknown) {
  return leggiJson(await fetch("/api/studio/doppia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}
async function carica(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const firma = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) }));
  if (!firma.ok) return { ok: false, error: firma.error ?? "caricamento non riuscito" };
  const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
  if (!su.ok) return { ok: false, error: `Storage HTTP ${su.status}` };
  const pub = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "url_pubblico", path: firma.path }) }));
  return pub.ok ? { ok: true, url: pub.url } : { ok: false, error: pub.error ?? "URL non disponibile" };
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const sec = (s: number) => `${s.toFixed(1)}s`;
const RIMEDIO: Record<string, { label: string; classe: string }> = {
  sta: { label: "ci sta", classe: "ok" }, allunga: { label: "si allunga nel silenzio", classe: "ok" },
  stringi: { label: "da stringere", classe: "warn" }, accelera: { label: "da accelerare", classe: "warn" }, spezza: { label: "non ci sta", classe: "ko" },
};
const MODI: { id: Modo; label: string }[] = [
  { id: "fascia", label: "Copri con una fascia opaca e scrivi sopra" },
  { id: "sostituisci", label: "Ridisegna la pillola dell'originale" },
  { id: "niente", label: "Nessun testo da coprire: sottotitoli dove è libero" },
];
const NOME_TIPO: Record<string, string> = { titolo: "titolo", parola: "parola a tempo", sottotitolo: "sottotitolo", grafica: "grafica" };

/** Gli istanti in cui guardare i sottotitoli: a metà di blocchi parlati
 *  sparsi lungo il video — è lì che il testo inciso c'è di sicuro. */
function istantiParlati(b: Blocco[], n = 4): number[] {
  if (b.length === 0) return [];
  const passo = Math.max(1, Math.floor(b.length / n));
  return b.filter((_, i) => i % passo === 0).slice(0, n).map((x) => (x.da + x.a) / 2);
}

export default function DoppiaggioStudio({ lingue, linguaBrand, voci, elevenlabs }: { lingue: Lingua[]; linguaBrand: string; voci: VoceEL[]; elevenlabs: boolean }) {
  const [uscita, setUscita] = useState<Uscita>("rifai");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [durata, setDurata] = useState<number | null>(null);
  const [formato, setFormato] = useState("9:16");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [analisi, setAnalisi] = useState<{ blocchi: Blocco[]; lingua_origine: string | null; parlato: number; parole: number } | null>(null);
  const [schema, setSchema] = useState<Scomposizione | null>(null);
  const [schemaErr, setSchemaErr] = useState<string | null>(null);
  const [lettura, setLettura] = useState<{ lettura: Lettura; copertura: Copertura } | null>(null);
  const [letturaErr, setLetturaErr] = useState<string | null>(null);
  const [origine, setOrigine] = useState("");
  const [target, setTarget] = useState(linguaBrand);
  const [mercato, setMercato] = useState("");
  const [voce, setVoce] = useState("");
  const [vociT, setVociT] = useState<VoceT[] | null>(null);
  const [piano, setPiano] = useState<Piano | null>(null);
  const [modo, setModo] = useState<Modo>("niente");
  const [copriY, setCopriY] = useState(84);
  const [copriPad, setCopriPad] = useState(8);
  const [colori, setColori] = useState<{ fondo: string; testo: string }>({ fondo: "#000000", testo: "#ffffff" });
  const [creato, setCreato] = useState<{ id: number; editor: string; scene: number; voci: number; sottotitoli: number; nota: string | null; avvisi: string[] } | null>(null);

  // Il rifacimento
  const [inq, setInq] = useState<Finestra[] | null>(null);
  const [anteprime, setAnteprime] = useState<string[]>([]);
  const [letture, setLetture] = useState<LetturaInquadratura[] | null>(null);
  const [inqErr, setInqErr] = useState<string | null>(null);
  const [pianoInq, setPianoInq] = useState<{ voci: VocePianoInq[]; clip: number; daSchedare: number } | null>(null);
  const [scelte, setScelte] = useState<Record<number, number | null>>({});
  const [traduzioni, setTraduzioni] = useState<Record<string, string>>({});
  const [marchio, setMarchio] = useState<string | null>(null);
  const [formatoUscita, setFormatoUscita] = useState("9:16");
  const [musica, setMusica] = useState<{ nome: string; url: string } | null>(null);
  const [rifatto, setRifatto] = useState<{ id: number; editor: string; durata: number; durata_originale: number; pezzi: number; dalla_libreria: number; scritte: number; avvisi: string[] } | null>(null);

  useEffect(() => {
    if (!file) return;
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      setDurata(v.duration);
      const r = v.videoWidth / v.videoHeight;
      setFormato(r > 1.3 ? "16:9" : r > 0.9 ? "1:1" : r > 0.7 ? "4:5" : "9:16");
      URL.revokeObjectURL(v.src);
    };
    v.src = URL.createObjectURL(file);
  }, [file]);

  /** Lo schema dell'ad: sezioni con i secondi, angolo, perché quell'ordine. */
  async function scomponi(b: Blocco[]) {
    setSchema(null); setSchemaErr(null);
    const r = await post({ azione: "scomponi", blocchi: b });
    if (!r.ok) { setSchemaErr(r.error); return; }
    setSchema(r.scomposizione);
  }

  /** Dove stanno i sottotitoli incisi: fotogrammi dal file, li guarda Claude. */
  async function doveTesto(b: Blocco[]) {
    setLettura(null); setLetturaErr(null);
    if (!file) return;
    const src = URL.createObjectURL(file);
    const foto = await fotogrammiDa(src, istantiParlati(b), false);
    URL.revokeObjectURL(src);
    if (foto.length === 0) { setLetturaErr("Il browser non è riuscito a estrarre i fotogrammi: scegli a mano come mettere i sottotitoli."); return; }
    const r = await post({ azione: "dove_testo", fotogrammi: foto, formato });
    if (!r.ok) { setLetturaErr(r.error); return; }
    setLettura({ lettura: r.lettura, copertura: r.copertura });
    const m = r.copertura?.modo as Copertura["modo"];
    setModo(m === "sostituisci" || m === "niente" ? m : "fascia");
    if (r.banda) { setCopriY(r.banda.y); setCopriPad(r.banda.padY); }
    if (r.lettura?.coloreFondo || r.lettura?.coloreTesto) {
      setColori({ fondo: r.lettura.coloreFondo ?? "#000000", testo: r.lettura.coloreTesto ?? "#ffffff" });
    }
  }

  /** Le inquadrature dell'originale, cosa c'è scritto su ognuna, e dove
   *  trovare in libreria il girato pulito che le sostituisce. */
  async function studiaInquadrature() {
    setInq(null); setAnteprime([]); setLetture(null); setInqErr(null); setPianoInq(null); setScelte({});
    if (!file) return;
    const src = URL.createObjectURL(file);
    try {
      const { diffs, durata: d } = await differenzeFotogrammi(src, 4);
      const lunghezza = d || durata || 0;
      const grezzi = tagliDaDifferenze(diffs, 4, lunghezza);
      if (grezzi.length === 0 || diffs.every((x) => x === 0)) { setInqErr("Il browser non è riuscito a leggere il video per trovare le inquadrature."); return; }
      // Al fotogramma: a 4 al secondo un taglio può arrivare un quarto di
      // secondo in ritardo, e sull'originale sarebbe un lampo dell'inquadratura dopo.
      const tagli = finestreDaTagli(await affinaTagli(src, grezzi.slice(1).map((f) => f.da)), lunghezza);
      setInq(tagli);
      const foto = await fotogrammiDa(src, tagli.map(istanteDaGuardare), false);
      setAnteprime(foto);
      if (foto.length !== tagli.length) { setInqErr(`Letti ${foto.length} fotogrammi su ${tagli.length} inquadrature: riprova.`); return; }
      const r = await post({ azione: "leggi_inquadrature", fotogrammi: foto });
      if (!r.ok) { setInqErr(r.error); return; }
      const lett = r.letture as LetturaInquadratura[];
      setLetture(lett);
      const pr = await post({ azione: "piano_rifai", formato: formatoUscita, inquadrature: tagli.map((t, i) => ({ ...t, descrizione: lett[i]?.descrizione ?? "" })) });
      if (!pr.ok) { setInqErr(pr.error); return; }
      setPianoInq({ voci: pr.voci, clip: pr.clip_in_libreria, daSchedare: pr.da_schedare ?? 0 });
      const s: Record<number, number | null> = {};
      for (const v of pr.voci as VocePianoInq[]) s[v.i] = v.esito === "riuso" && v.media ? v.media.id : null;
      setScelte(s);
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  async function analizza() {
    if (!file) return;
    setErr(null); setBusy("carico"); setAnalisi(null); setVociT(null); setPiano(null); setCreato(null); setRifatto(null);
    setSchema(null); setLettura(null); setInq(null); setLetture(null); setPianoInq(null); setTraduzioni({});
    const up = await carica(file);
    if (!up.ok) { setErr(up.error); setBusy(null); return; }
    setUrl(up.url); setBusy("ascolto");
    const r = await post({ azione: "analizza", url: up.url });
    if (!r.ok) { setBusy(null); setErr(r.error); return; }
    setAnalisi(r); setOrigine(r.lingua_origine ?? "");
    // Le letture costano centesimi e girano insieme: una che fallisce non
    // ferma le altre, e nessuna ferma la traduzione.
    setBusy("studio");
    await Promise.all([scomponi(r.blocchi), doveTesto(r.blocchi), uscita === "rifai" ? studiaInquadrature() : Promise.resolve()]);
    setBusy(null);
  }

  async function traduci() {
    if (!analisi) return;
    setErr(null); setBusy("traduco"); setVociT(null); setPiano(null);
    const schermo = uscita === "rifai" && letture ? testiDaTradurre(letture) : [];
    const r = await post({ azione: "traduci", blocchi: analisi.blocchi, lingua: target, lingua_origine: origine || undefined, mercato: mercato || undefined, schermo });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setVociT(r.voci); setPiano(r.piano); setTraduzioni(r.traduzioni ?? {}); setMarchio(r.marchio ?? null);
  }

  function ritraduci(i: number, testo: string) {
    setVociT((v) => v ? v.map((x, k) => (k === i ? { ...x, tradotto: testo } : x)) : v);
  }

  async function crea() {
    if (!url || !vociT) return;
    setErr(null); setBusy("incido");
    const r = await post({
      azione: "crea", url, lingua: target, lingua_origine: origine || undefined, mercato: mercato || undefined,
      blocchi: vociT.map((v) => ({ ...v.blocco, tradotto: v.tradotto })),
      nome: file?.name.replace(/\.[a-z0-9]+$/i, ""), formato, voce: voce || undefined, durata_video: durata ?? undefined,
      copri: modo, copri_y: copriY, copri_pad: copriPad, colore_fondo: colori.fondo, colore_testo: colori.testo,
    });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setCreato(r);
  }

  async function caricaMusica(f: File | null) {
    if (!f) { setMusica(null); return; }
    setBusy("musica");
    const up = await carica(f);
    setBusy(null);
    if (!up.ok) { setErr(`Musica: ${up.error}`); return; }
    setMusica({ nome: f.name, url: up.url });
  }

  async function rifai() {
    if (!url || !vociT || !inq || !letture) return;
    setErr(null); setBusy("rifaccio"); setRifatto(null);
    const r = await post({
      azione: "rifai", url, lingua: target, lingua_origine: origine || undefined, mercato: mercato || undefined,
      blocchi: vociT.map((v) => ({ ...v.blocco, tradotto: v.tradotto })),
      inquadrature: inq.map((q, i) => ({
        da: q.da, a: q.a, media_id: scelte[i] ?? null,
        lettura: {
          descrizione: letture[i]?.descrizione ?? "", marchio: letture[i]?.marchio ?? false,
          testi: (letture[i]?.testi ?? []).map((t) => ({ tipo: t.tipo, testo: t.testo, y: t.y, colore_fondo: t.coloreFondo, colore_testo: t.coloreTesto })),
        },
      })),
      traduzioni, nome: file?.name.replace(/\.[a-z0-9]+$/i, ""), formato: formatoUscita, voce: voce || undefined,
      durata_video: durata ?? undefined, musica: musica?.url ?? null,
      fascia: lettura?.lettura ? { y: copriY, padY: copriPad } : null,
    });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setRifatto(r);
  }

  const nomeL = (id: string) => lingue.find((l) => l.id === id)?.nome ?? id;
  const caratteri = vociT ? vociT.reduce((n, v) => n + v.tradotto.length, 0) : 0;
  const clipScelte = useMemo(() => Object.values(scelte).filter((x) => x != null).length, [scelte]);
  const testiSchermo = useMemo(() => (letture ? testiDaTradurre(letture) : []), [letture]);

  return (
    <div className="dop">
      {err && <p className="pgd-warn">{err}</p>}
      {!elevenlabs && <p className="pgd-warn">ElevenLabs non è collegato: la voce nuova la fa lui. Collegalo in Integrazioni prima di incidere.</p>}

      <section className="strum-card">
        <h3>Come deve uscire</h3>
        <div className="dop-uscite" role="radiogroup">
          <button type="button" role="radio" aria-checked={uscita === "rifai"} className={`dop-uscita ${uscita === "rifai" ? "on" : ""}`} onClick={() => setUscita("rifai")} disabled={!!busy}>
            <b>Rifalla con il tuo girato</b>
            <span>Stesse inquadrature, stessi tempi, stesse scritte nello stesso stile, ma col girato pulito della tua libreria, la voce in una presa e il tuo marchio. È l&apos;ad da mandare in onda.</span>
          </button>
          <button type="button" role="radio" aria-checked={uscita === "doppia"} className={`dop-uscita ${uscita === "doppia" ? "on" : ""}`} onClick={() => setUscita("doppia")} disabled={!!busy}>
            <b>Doppia sopra l&apos;originale</b>
            <span>Il video così com&apos;è, la voce spenta e i sottotitoli coperti. Resta tutto quello che è inciso, marchio compreso: serve a studiarla.</span>
          </button>
        </div>
      </section>

      <section className="strum-card">
        <h3>1 · Il video</h3>
        <p className="pgd-nota">Si trascrive (Scribe, nell&apos;abbonamento ElevenLabs) e si taglia a blocchi sul silenzio vero. Poi si scompone{uscita === "rifai" ? ", si trovano le inquadrature, si legge cosa c'è scritto su ognuna e si cerca in libreria il girato che le sostituisce" : " e si cerca dove stanno i sottotitoli incisi"}.</p>
        <div className="strum-riga">
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {durata != null && <span className="pgd-nota">{mmss(durata)} · {formato}</span>}
          <button className="btn primary" type="button" disabled={!file || !!busy} onClick={() => void analizza()}>
            {busy === "carico" ? "Carico…" : busy === "ascolto" ? "Ascolto…" : busy === "studio" ? "Studio l'ad…" : "Leggi e scomponi"}
          </button>
        </div>
        {analisi && (
          <p className="pgd-nota">
            {analisi.parole} parole in {analisi.blocchi.length} blocchi · parlato {analisi.parlato.toFixed(1)}s ·
            lingua letta: <b>{analisi.lingua_origine ? nomeL(analisi.lingua_origine) : "non certa"}</b>
          </p>
        )}
      </section>

      {analisi && (schema || schemaErr) && (
        <section className="strum-card">
          <h3>2 · Perché funziona</h3>
          {schemaErr && <p className="pgd-warn">{schemaErr} <button className="btn ghost" type="button" disabled={!!busy} onClick={() => void scomponi(analisi.blocchi)}>Riprova</button></p>}
          {schema && (
            <>
              {schema.angolo && <p className="pgd-nota"><b>Angolo:</b> {schema.angolo}</p>}
              {schema.perche_ordine && <p className="pgd-nota"><b>Perché in quest&apos;ordine:</b> {schema.perche_ordine}</p>}
              <div className="dop-schema">
                <table>
                  <thead><tr><th>Quando</th><th>Sezione</th><th>Che lavoro fa</th><th>Ritmo</th></tr></thead>
                  <tbody>
                    {schema.sezioni.map((s, i) => (
                      <tr key={i}>
                        <td className="dop-tempo">{mmss(s.da)}–{mmss(s.a)}</td>
                        <td><b>{s.nome}</b></td>
                        <td>{s.lavoro}</td>
                        <td>{s.ritmo ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {schema.avvisi.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
            </>
          )}
        </section>
      )}

      {uscita === "rifai" && analisi && (
        <section className="strum-card">
          <h3>3 · Le inquadrature, e il tuo girato per ognuna</h3>
          {!inq && !inqErr && (
            <p className="pgd-nota">
              {busy === "studio" ? "Cerco le inquadrature…" : <button className="btn primary" type="button" disabled={!!busy} onClick={() => { setBusy("studio"); void studiaInquadrature().finally(() => setBusy(null)); }}>Trova le inquadrature</button>}
            </p>
          )}
          {inqErr && <p className="pgd-warn">{inqErr} <button className="btn ghost" type="button" disabled={!!busy} onClick={() => { setBusy("studio"); void studiaInquadrature().finally(() => setBusy(null)); }}>Riprova</button></p>}
          {inq && (
            <p className="pgd-nota">
              {inq.length} inquadrature
              {pianoInq ? ` · ${clipScelte} dal tuo girato, ${inq.length - clipScelte} dall'originale · ${pianoInq.clip} clip in libreria` : letture ? " · cerco in libreria…" : " · leggo cosa c'è scritto…"}
            </p>
          )}
          {pianoInq && pianoInq.clip > 0 && pianoInq.daSchedare > 0 && (
            <p className="pgd-nota">
              △ {pianoInq.daSchedare} clip della libreria non dicono se dentro qualcuno parla, e sotto una voce non si propongono.{" "}
              <a className="day-link" href="/studio/libreria">Libreria → Metti in ordine</a> le classifica, poi rifai la ricerca.
            </p>
          )}
          {pianoInq && pianoInq.clip === 0 && (
            <p className="pgd-warn">La libreria non ha clip video: ogni inquadratura resterebbe quella dell&apos;originale, con le scritte incise e il marchio del concorrente. Carica prima il tuo girato in Libreria.</p>
          )}
          {inq && (
            <div className="dop-inq">
              {inq.map((q, i) => {
                const l = letture?.[i];
                const v = pianoInq?.voci.find((x) => x.i === i);
                const opzioni = v ? [...(v.media ? [v.media] : []), ...v.alternative] : [];
                const scelta = scelte[i] ?? null;
                return (
                  <div key={i} className={`dop-inq-riga ${scelta == null ? "orig" : "pulita"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- un fotogramma estratto nel browser, non un'immagine da ottimizzare */}
                    {anteprime[i] ? <img src={anteprime[i]} alt={`Inquadratura ${i + 1}`} className="dop-inq-img" /> : <div className="dop-inq-img" />}
                    <div className="dop-inq-testo">
                      <div className="dop-meta"><b>{i + 1}</b> <span>{mmss(q.da)}–{mmss(q.a)} · {sec(q.a - q.da)}</span>{l?.marchio && <span className="dop-tag ko">marchio</span>}</div>
                      <div>{l?.descrizione || "—"}</div>
                      {l && l.testi.length > 0 && (
                        <div className="dop-scritte">
                          {l.testi.map((t, k) => <span key={k} className="dop-tag" title={NOME_TIPO[t.tipo]}>{NOME_TIPO[t.tipo]}: {t.testo}</span>)}
                        </div>
                      )}
                      {v && (
                        <select className="sb-mani" value={scelta ?? ""} onChange={(e) => setScelte((s) => ({ ...s, [i]: e.target.value ? Number(e.target.value) : null }))}>
                          {opzioni.map((c) => <option key={c.id} value={c.id}>{c.codice}{c.titolo ? ` · ${c.titolo}` : ""}{c.durata ? ` · ${c.durata}s` : ""}</option>)}
                          <option value="">Originale (con le scritte incise)</option>
                        </select>
                      )}
                      {v?.esito === "manca" && scelta == null && <span className="pgd-nota">{v.motivo}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {analisi && (
        <section className="strum-card">
          <h3>{uscita === "rifai" ? "4" : "3"} · La lingua nuova</h3>
          <div className="strum-riga">
            <select className="sb-mani" value={origine} onChange={(e) => setOrigine(e.target.value)} title="Lingua di partenza">
              <option value="">Parte da: {analisi.lingua_origine ? nomeL(analisi.lingua_origine) : "?"}</option>
              {lingue.map((l) => <option key={l.id} value={l.id}>{l.bandiera} da {l.nome}</option>)}
            </select>
            <select className="sb-mani" value={target} onChange={(e) => setTarget(e.target.value)} title="Lingua di arrivo">
              {lingue.map((l) => <option key={l.id} value={l.id}>{l.bandiera} → {l.nome}</option>)}
            </select>
            <select className="sb-mani" value={mercato} onChange={(e) => setMercato(e.target.value)} title="Mercato: valuta e prezzi restano suoi">
              <option value="">🎯 Mercato — come la lingua</option>
              {lingue.map((l) => <option key={l.id} value={l.id}>🎯 {l.nome}</option>)}
            </select>
            <button className="btn primary" type="button" disabled={!!busy || !target || (uscita === "rifai" && !letture)} onClick={() => void traduci()}>{busy === "traduco" ? "Traduco…" : "Traduci"}</button>
          </div>
          <p className="pgd-nota">
            Transcreazione dentro il budget di parole di ogni blocco. Il marchio del concorrente diventa {marchio ? <b>{marchio}</b> : "il tuo"}, nella voce e nelle scritte.
            {uscita === "rifai" && testiSchermo.length > 0 && ` Insieme si traducono ${testiSchermo.length} scritte a schermo.`}
          </p>
        </section>
      )}

      {vociT && piano && (
        <section className="strum-card">
          <h3>{uscita === "rifai" ? "5" : "4"} · La tenuta, blocco per blocco</h3>
          <p className="pgd-nota">{piano.blocchi} blocchi · {piano.daSistemare} da sistemare · {piano.bloccanti} che non ci stanno. Correggi il testo dove serve.</p>
          {piano.avvisi.filter((a) => uscita === "doppia" || !a.startsWith("Senza lip-sync")).map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
          <div className="dop-blocchi">
            {vociT.map((v, i) => {
              const r = RIMEDIO[v.tenuta.rimedio] ?? RIMEDIO.sta;
              return (
                <div key={i} className={`dop-blocco ${r.classe}`}>
                  <div className="dop-meta"><b>{mmss(v.blocco.da)}–{mmss(v.blocco.a)}</b> <span>{v.tenuta.parole}/{v.tenuta.capienza} parole · {r.label}</span></div>
                  <div className="dop-orig">{v.blocco.testo}</div>
                  <textarea rows={2} value={v.tradotto} onChange={(e) => ritraduci(i, e.target.value)} />
                </div>
              );
            })}
          </div>

          {uscita === "rifai" && Object.keys(traduzioni).length > 0 && (
            <>
              <h4 className="dop-sotto">Le scritte a schermo</h4>
              <div className="dop-blocchi">
                {Object.entries(traduzioni).map(([orig, it]) => (
                  <div key={orig} className="dop-blocco ok">
                    <div className="dop-orig">{orig}</div>
                    <input value={it} onChange={(e) => setTraduzioni((t) => ({ ...t, [orig]: e.target.value }))} />
                  </div>
                ))}
              </div>
            </>
          )}

          {uscita === "doppia" && (
            <>
              <h4 className="dop-sotto">I sottotitoli</h4>
              {letturaErr && <p className="pgd-nota">△ {letturaErr}</p>}
              {lettura && (
                <p className="pgd-nota">
                  {lettura.lettura
                    ? <>Sottotitoli incisi trovati fra il <b>{Math.round(lettura.lettura.regione.da * 100)}%</b> e il <b>{Math.round(lettura.lettura.regione.a * 100)}%</b> dell&apos;altezza. {lettura.copertura.perche}</>
                    : lettura.copertura.perche}
                </p>
              )}
              {lettura?.copertura.modo === "impossibile" && (
                <p className="pgd-warn">Il testo inciso si muove e non ha un fondo: una fascia ferma lo copre solo dove sta. Guarda il risultato nell&apos;editor prima di consegnarlo.</p>
              )}
              <div className="strum-riga">
                <select className="sb-mani" value={modo} onChange={(e) => setModo(e.target.value as Modo)} title="Come mettere i sottotitoli nuovi">
                  {MODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
                {modo !== "niente" && (
                  <label className="strum-campo">centro (% dall&apos;alto) <input type="number" min={2} max={98} value={copriY} onChange={(e) => setCopriY(Number(e.target.value) || 84)} style={{ width: 64 }} /></label>
                )}
                {modo === "fascia" && (
                  <label className="strum-campo">altezza fascia <input type="number" min={0} max={40} value={copriPad} onChange={(e) => setCopriPad(Number(e.target.value) || 0)} style={{ width: 56 }} /></label>
                )}
                {modo === "sostituisci" && (
                  <>
                    <label className="strum-campo">fondo <input type="color" value={colori.fondo} onChange={(e) => setColori((c) => ({ ...c, fondo: e.target.value }))} /></label>
                    <label className="strum-campo">testo <input type="color" value={colori.testo} onChange={(e) => setColori((c) => ({ ...c, testo: e.target.value }))} /></label>
                  </>
                )}
              </div>
            </>
          )}

          {uscita === "rifai" && (
            <div className="strum-riga">
              <label className="strum-campo">formato
                <select className="sb-mani" value={formatoUscita} onChange={(e) => setFormatoUscita(e.target.value)}>
                  {["9:16", "4:5", "1:1", "16:9"].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </label>
              <label className="strum-campo">musica sotto la voce <input type="file" accept="audio/*" onChange={(e) => void caricaMusica(e.target.files?.[0] ?? null)} /></label>
              {musica && <span className="pgd-nota">♪ {musica.nome}</span>}
            </div>
          )}

          <div className="strum-riga">
            <select className="sb-mani" value={voce} onChange={(e) => setVoce(e.target.value)} title="La voce che legge">
              <option value="">Voce predefinita del brand</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            {uscita === "rifai"
              ? <button className="btn primary" type="button" disabled={!!busy || !elevenlabs || !inq || !letture} onClick={() => void rifai()}>{busy === "rifaccio" ? "Incido la voce e rimonto…" : `6 · Rifalla: ${clipScelte} inquadrature col tuo girato`}</button>
              : <button className="btn primary" type="button" disabled={!!busy || !elevenlabs} onClick={() => void crea()}>{busy === "incido" ? "Incido le voci…" : `5 · Incidi ${vociT.length} voci e apri l'editor`}</button>}
          </div>
          <p className="pgd-nota">
            ≈ {caratteri.toLocaleString("it-IT")} caratteri di voce, dall&apos;abbonamento ElevenLabs: non toccano il budget AI.
            {uscita === "rifai"
              ? " La voce è una presa sola e comanda i tempi: ogni inquadratura dura quanto la frase che ci cade sopra."
              : " Il lip-sync sulle labbra in primo piano si aggiunge dopo, scena per scena, a listino."}
          </p>
          {uscita === "doppia" && creato && (
            <>
              <p className="pgd-nota">
                ✓ Progetto creato: {creato.scene} pezzi, {creato.voci} voci incise, {creato.sottotitoli} righe di sottotitoli{creato.nota ? ` · ${creato.nota}` : ""}.{" "}
                <a className="btn primary" href={creato.editor}>Apri l&apos;editor</a>{" "}
                <a className="btn ghost" href={`/studio/${creato.id}`}>Storyboard</a>
              </p>
              {creato.avvisi?.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
            </>
          )}
          {uscita === "rifai" && rifatto && (
            <>
              <p className="pgd-nota">
                ✓ Rifatta: {rifatto.pezzi} inquadrature ({rifatto.dalla_libreria} col tuo girato), {rifatto.scritte} scritte, {sec(rifatto.durata)} contro i {sec(rifatto.durata_originale)} dell&apos;originale.{" "}
                <a className="btn primary" href={rifatto.editor}>Apri l&apos;editor</a>{" "}
                <a className="btn ghost" href={`/studio/${rifatto.id}`}>Storyboard</a>
              </p>
              {rifatto.avvisi.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
            </>
          )}
        </section>
      )}
    </div>
  );
}
