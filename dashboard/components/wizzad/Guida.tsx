"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useState } from "react";
import { blocco, bloccoTotale, chiParla, iniziale, MAX_RIFERIMENTI, muovi, PARTENZE, PASSI, riassunti, richiesta, SPUNTI, type StatoGuida } from "@/lib/wizzad/guida";
import { BROLL, FEDELTA, MODI, proponiMancanti, type Modo } from "@/lib/wizzad/copy";
import { PROVE_N } from "@/lib/wizzad/prove";
import { FORMATI, formato as formatoDi } from "@/lib/wizzad/formati";
import { avvisoDurata, minuti, parole, promessaDiGuadagno, riepilogo, totale } from "@/lib/wizzad/copione";
import { euro } from "@/lib/wizzad/conto";
import Sorgente from "./Sorgente";

type Avatar = { id: number; name: string };
type Clip = { id: number; url: string; kind: string; titolo: string | null; durata_s: number | null };

const TESTE = [
  ["Da dove parti?", "Il modo più sicuro è un video che funziona già. Se non ce l'hai, scegli un'altra strada."],
  ["Che formato?", "Ogni formato ha la sua ricetta. Per ora il motore fa «Persona che parla»: gli altri arrivano uno alla volta."],
  ["Prima il copy, poi le scene", "Una battuta per scena. Cambia quello che vuoi: se cambi una battuta, cambia solo la sua scena."],
  ["Chi c'è, dove, come", "La ricetta dice chi c'è e dove sta. Qui scegli il resto: vale per tutte le scene."],
];

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

export default function Guida({ avatar, clip = [] }: { avatar: Avatar[]; clip?: Clip[] }) {
  const router = useRouter();
  const [st, fai] = useReducer(muovi, undefined, iniziale);
  const [modifica, setModifica] = useState(-1);
  const [caricando, setCaricando] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [lavoro, setLavoro] = useState<string | null>(null); // cosa sta facendo il modello
  const [popup, setPopup] = useState(false);
  const [prove, setProve] = useState<{ euro: number | null; op: string | null; pronte: { id: number; url: string }[]; inVolo: number; chiedi: boolean }>({ euro: null, op: null, pronte: [], inVolo: 0, chiedi: false });
  const f = formatoDi(st.formato);
  const ferma = blocco(st);
  const nomi = Object.fromEntries(avatar.map((a) => [`avatar:${a.id}`, a.name]));
  const sums = riassunti(st, nomi);

  async function carica(file: File) {
    setErrore(null); setCaricando("Carico il video…");
    try {
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name, content_type: file.type || "video/mp4" });
      if (!firma.ok) throw new Error(firma.error ?? "caricamento non riuscito");
      const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
      if (!su.ok) throw new Error(su.status === 413 ? "il file è troppo grande" : `archivio HTTP ${su.status}`);
      fai({ t: "video", video: { nome: file.name, path: firma.path }, trascrizione: "" });
    } catch (e) {
      setErrore(`Il video non si è caricato: ${e instanceof Error ? e.message : "errore"}.`);
    } finally { setCaricando(null); }
  }

  async function trascrivi() {
    if (!st.video) return;
    setErrore(null); setCaricando("Trascrivo il video…");
    const r = await post("/api/wizzad/trascrivi", { path: st.video.path });
    setCaricando(null);
    if (!r.ok) { setErrore(r.error ?? "Trascrizione non riuscita."); return; }
    fai({ t: "video", video: st.video, trascrizione: r.testo ?? "" });
  }

  const copyAttuale = () => st.battute.map((b) => ({ blocco: b.blocco, testo: b.testo, secondi: b.secondi }));

  async function proponiAngoli() {
    setErrore(null); setLavoro("Cerco tre angoli…");
    const r = await post("/api/wizzad/copy", { azione: "angoli", angolo: st.angolo, fedelta: st.fedelta, battute: copyAttuale() });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "Gli angoli non sono arrivati."); return; }
    fai({ t: "angoli", angoli: r.angoli });
  }

  async function riscrivi(i: number, modo: Modo) {
    setErrore(null); setLavoro(`Riscrivo la battuta ${i + 1}…`);
    const r = await post("/api/wizzad/copy", { azione: "riscrivi", i, modo, angolo: st.angolo, fedelta: st.fedelta, battute: copyAttuale() });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "La battuta non è stata riscritta."); return; }
    fai({ t: "battuta", i, testo: r.testo });
  }

  async function scriviDallaBibbia() {
    setErrore(null); setLavoro("Scrivo il copy dalla Bibbia…");
    const r = await post("/api/wizzad/copy", { azione: "scrivi", formato: st.formato, angolo: st.angolo });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "Il copy non è arrivato."); return; }
    fai({ t: "battute", battute: r.battute });
  }

  async function preventivoProve() {
    setErrore(null);
    const r = await post("/api/wizzad/prove", { azione: "preventivo" });
    if (!r.ok) { setErrore(r.error ?? "Preventivo non riuscito."); return; }
    setProve((p) => ({ ...p, euro: r.euro, chiedi: true }));
  }

  async function generaProve() {
    const avId = /^avatar:(\d+)$/.exec(st.scelte.volto ?? "")?.[1];
    setErrore(null); setProve((p) => ({ ...p, chiedi: false, inVolo: PROVE_N, pronte: [] }));
    const r = await post("/api/wizzad/prove", { azione: "genera", conferma: true, avatar_id: avId ? Number(avId) : null, scelte: st.scelte });
    if (!r.ok) { setProve((p) => ({ ...p, inVolo: 0 })); setErrore(r.error ?? "Le prove non sono partite."); return; }
    setProve((p) => ({ ...p, op: r.op, inVolo: r.avviate }));
  }

  useEffect(() => {
    if (!prove.op || prove.inVolo <= 0) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/wizzad/prove?op=${prove.op}`).then((x) => x.json()).catch(() => null);
      if (!r?.ok) return;
      setProve((p) => ({ ...p, pronte: r.pronte, inVolo: Math.max(0, p.inVolo - (r.pronte.length - p.pronte.length)) }));
      if (r.errore && !r.in_volo) { setErrore(r.errore); setProve((p) => ({ ...p, inVolo: 0 })); }
    }, 6000);
    return () => clearInterval(t);
  }, [prove.op, prove.inVolo]);

  async function crea() {
    setErrore(null); setCreando(true);
    const r = await post("/api/wizzad/ad", richiesta(st));
    if (!r.ok) { setCreando(false); setErrore(r.error ?? "L'ad non si è creata."); return; }
    router.push(`/wizzad/ad/${r.id}`);
  }

  const volti = avatar.map((a) => ({ valore: `avatar:${a.id}`, etichetta: a.name }));
  const opzioni = (id: string, base: string[]) => (id === "volto" ? volti : base.map((o) => ({ valore: o, etichetta: o })));
  const tot = totale(st.battute);
  const durata = st.passo >= 2 ? avvisoDurata(st.battute, f.secondi.min, f.secondi.max) : null;
  const genere = st.passo === 3 ? chiParla(st) : null;
  const mancanti = proponiMancanti(f.controlli.map((c) => ({ id: c.id, etichetta: c.etichetta, opzioni: opzioni(c.id, c.opzioni) })), st.scelte);
  const nomeProposto = `${f.nome} · ${st.variante + 1}`;
  // Cosa resterebbe da fare se si accettassero le proposte del pop-up: se niente, il bottone è attivo.
  const bloccoSim = blocco({ ...st, scelte: { ...st.scelte, ...Object.fromEntries(mancanti.map((m) => [m.id, m.valore])) }, nome: st.nome.trim() || nomeProposto });
  const vuoteCopy = !st.battute.length || st.battute.every((b) => !b.testo.trim());

  return (
    <div className="wz-guida">
      <aside className="wz-passi">
        <h1 style={{ fontSize: 24 }}>Nuova ad</h1>
        <p className="wz-sub" style={{ margin: "0 0 10px" }}>Quattro scelte, una alla volta. Il resto lo preparo io.</p>
        {PASSI.map((t, i) => (
          <button key={t} className={`wz-passo${i === st.passo ? " cur" : i < st.passo ? " fatto" : ""}`} onClick={() => fai({ t: "vai", passo: i })} aria-current={i === st.passo ? "step" : undefined}>
            <span className="wz-pallino">{i < st.passo ? "✓" : i + 1}</span>
            <span><b style={{ fontSize: 14 }}>{t}</b><small>{i <= st.passo ? sums[i] : "Da fare"}</small></span>
          </button>
        ))}
        <Link href="/wizzad" className="wz-nota" style={{ padding: "12px" }}>Esci: faccio da solo</Link>
      </aside>

      <section className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 18, padding: 24 }}>
        <div>
          <span className="wz-kicker">Passo {st.passo + 1} di 4</span>
          <h2 style={{ marginTop: 4 }}>{TESTE[st.passo][0]}</h2>
          <p className="wz-sub" style={{ margin: "4px 0 0" }}>{TESTE[st.passo][1]}</p>
        </div>

        {st.passo === 0 && (
          <>
            <div className="wz-griglia">
              {PARTENZE.map((p) => (
                <button key={p.id} className={`wz-scelta${st.partenza === p.id ? " on" : ""}`} onClick={() => fai({ t: "partenza", partenza: p.id })} aria-pressed={st.partenza === p.id}>
                  <b>{p.nome}</b><span>{p.testo}</span>{p.consigliato && <em className="wz-tag ok" style={{ fontStyle: "normal" }}>consigliato</em>}
                </button>
              ))}
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input type="checkbox" checked={st.libero} onChange={(e) => fai({ t: "libero", libero: e.target.checked })} style={{ width: "auto" }} />
              <span><b>Sono esperto: salto la guida.</b> Tutti i passi restano aperti e salti dove vuoi. Le regole ci sono lo stesso quando crei.</span>
            </label>
            {st.partenza === "video" && (
              <div className="wz-caricamento">
                <b>{st.video ? st.video.nome : "Scegli il video che ti piace"}</b>
                <span className="wz-nota">Un'ad, un reel, una VSL. MP4 o MOV.</span>
                <label className="wz-btn chiaro piccolo" style={{ cursor: "pointer" }}>
                  {st.video ? "Scegli un altro file" : "Scegli il file"}
                  <input type="file" accept="video/mp4,video/quicktime,video/*" hidden onChange={(e) => { const x = e.target.files?.[0]; if (x) carica(x); }} />
                </label>
                {st.video && (
                  st.trascrizione
                    ? <span className="wz-tag ok">✓ Trascritto: {parole(st.trascrizione)} parole, pronte per il copy</span>
                    : <button className="wz-btn piccolo" onClick={trascrivi} disabled={!!caricando}>Trascrivi il video · crediti dell'abbonamento ElevenLabs</button>
                )}
                <Sorgente
                  path={st.video?.path || null}
                  occupato={!!caricando}
                  onTesto={(testo, link) => fai({ t: "video", video: link ? { nome: link, path: "" } : st.video, trascrizione: testo })}
                  onFormato={(id) => fai({ t: "formato", formato: id })}
                />
                <span className="wz-nota">Del video di partenza prendo struttura e ritmo. Le sue clip restano materiale di studio: non vanno mai in onda.</span>
              </div>
            )}
            {st.partenza === "copione" && (
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="wz-nota">Incolla il testo, una battuta per riga. Al passo 3 lo ritrovi diviso, ognuna coi suoi secondi.</span>
                <textarea rows={8} value={st.testo} onChange={(e) => fai({ t: "testo", testo: e.target.value })} placeholder="Incolla il copione, anche di un'ad che hai già fatto." />
              </label>
            )}
            {st.partenza === "formato" && <p className="wz-nota">Al prossimo passo scegli il formato. Il copy lo scrivi al passo 3, battuta per battuta.</p>}
          </>
        )}

        {st.passo === 1 && (
          <>
            <div className="wz-griglia">
              {FORMATI.map((x) => (
                <button key={x.id} className={`wz-scelta${st.formato === x.id ? " on" : ""}`} onClick={() => fai({ t: "formato", formato: x.id })} aria-pressed={st.formato === x.id}>
                  <b style={{ display: "flex", gap: 8, alignItems: "center" }}>{x.nome}{x.attivo ? <em className="wz-tag ok" style={{ fontStyle: "normal" }}>{euro(x.costoMisurato)}</em> : <em className="wz-tag" style={{ fontStyle: "normal" }}>in arrivo</em>}</b>
                  <span>{x.testo}</span>
                </button>
              ))}
            </div>
            <section aria-label="La ricetta del formato" style={{ background: "#F7F8FA", borderRadius: 14, padding: 16 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                <span className="wz-kicker">La ricetta di «{f.nome}» · vale per tutta l'ad</span>
                <span style={{ flex: 1 }} />
                {f.varianti.map((v, i) => <button key={v} className={`wz-chip${st.variante === i ? " on" : ""}`} onClick={() => fai({ t: "variante", variante: i })}>{v}</button>)}
              </div>
              <div className="wz-righe">
                {[["Chi c'è", f.ricetta.chi], ["Dove sta", f.ricetta.dove], ["Durata tipica", f.ricetta.durata], ["Pro", f.ricetta.pro], ["Contro", f.ricetta.contro]].map(([k, v]) => (
                  <div key={k} className="wz-riga"><span>{k}</span><span>{v}</span></div>
                ))}
              </div>
            </section>
            <section aria-label="Materiale da cui prendere spunto" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="wz-kicker">Vuoi prendere spunto da materiale che hai già? (facoltativo)</span>
              {clip.length === 0
                ? <span className="wz-nota">La Libreria è ancora vuota: carica del girato e lo ritrovi qui.</span>
                : (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {clip.map((c) => {
                      const on = st.riferimenti.some((r) => r.id === c.id);
                      return (
                        <button key={c.id} className={`wz-chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => fai({ t: "riferimento", r: { id: c.id, nome: c.titolo ?? `Clip ${c.id}`, url: c.url } })}>
                          {c.titolo ?? `Clip ${c.id}`}
                        </button>
                      );
                    })}
                  </div>
                )}
              {st.riferimenti.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="wz-nota">Cosa ne prendo ({st.riferimenti.length} di {MAX_RIFERIMENTI}):</span>
                  {SPUNTI.map((x) => <button key={x.id} className={`wz-chip${st.spunti.includes(x.id) ? " on" : ""}`} aria-pressed={st.spunti.includes(x.id)} onClick={() => fai({ t: "spunto", spunto: x.id })}>{x.nome}</button>)}
                </div>
              )}
            </section>
          </>
        )}

        {st.passo === 2 && (
          <div className="wz-due">
            <section className="wz-copione" aria-label="Il copione">
              {vuoteCopy && (
                <div style={{ padding: "0 0 10px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="wz-btn piccolo" onClick={scriviDallaBibbia} disabled={!!lavoro}>Scrivilo tu, dalla Bibbia · centesimi</button>
                  <span className="wz-nota">Oppure scrivi tu ogni battuta qui sotto.</span>
                </div>
              )}
              {st.battute.map((b, i) => (
                <div key={i} className="wz-battuta">
                  <span className="n">{i + 1}</span>
                  <span className="blocco">{b.blocco}</span>
                  <span>
                    {modifica === i
                      ? <textarea rows={3} value={b.testo} onChange={(e) => fai({ t: "battuta", i, testo: e.target.value })} aria-label={`Battuta ${i + 1}`} autoFocus />
                      : <span style={{ fontSize: 14.5 }}>{b.testo || <em className="wz-nota">Da scrivere</em>}</span>}
                    {promessaDiGuadagno(b.testo) && (
                      <span className="wz-avviso" style={{ display: "block", marginTop: 6 }}>
                        <b>È una promessa di guadagno: così non può uscire.</b> Riscrivila tu, o{" "}
                        <button className="wz-chip" onClick={() => riscrivi(i, "senza-promessa")} disabled={!!lavoro}>togli la promessa</button>
                      </span>
                    )}
                    {b.testo.trim() && (
                      <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }} aria-label={`Riscrivi la battuta ${i + 1}`}>
                        {MODI.map((m) => <button key={m.id} className="wz-chip" onClick={() => riscrivi(i, m.id)} disabled={!!lavoro}>{m.nome}</button>)}
                      </span>
                    )}
                  </span>
                  <span className="sec">{b.secondi} s<button className="wz-chip" onClick={() => setModifica(modifica === i ? -1 : i)}>{modifica === i ? "Fatto" : "Cambia"}</button></span>
                </div>
              ))}
              <span className="wz-nota" style={{ paddingTop: 10 }}>Le scene nascono da qui: se cambi una battuta, cambia solo la sua scena.</span>
            </section>
            <aside style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="wz-kicker">L'angolo</span>
                <input value={st.angolo} onChange={(e) => fai({ t: "angolo", angolo: e.target.value })} placeholder="«Il modello è sbagliato, non tu»" />
                <span className="wz-nota">Facoltativo. Resta scritto sull'ad.</span>
                <button type="button" className="wz-btn chiaro piccolo" onClick={proponiAngoli} disabled={!!lavoro}>Proponimi tre angoli · centesimi</button>
                {st.angoliProposti.map((a) => (
                  <button type="button" key={a} className={`wz-chip${st.angolo === a ? " on" : ""}`} style={{ textAlign: "left" }} onClick={() => fai({ t: "angolo", angolo: a })}>{a}</button>
                ))}
                {st.angoliProposti.length > 0 && <span className="wz-nota">Scegline uno per iniziare; gli altri due puoi testarli con una variante.</span>}
              </label>
              {(st.partenza === "video" || st.partenza === "copione") && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="wz-kicker">Quanto resto vicino all'originale</span>
                  {FEDELTA.map((x) => (
                    <button type="button" key={x.id} className={`wz-scelta${st.fedelta === x.id ? " on" : ""}`} aria-pressed={st.fedelta === x.id} onClick={() => fai({ t: "fedelta", fedelta: x.id })}>
                      <b>{x.nome}</b><span>{x.testo}</span>
                    </button>
                  ))}
                </div>
              )}
              {st.partenza === "video" && st.trascrizione && <span className="wz-nota">Il testo viene dal video di partenza, diviso in battute. Riscrivilo con le nostre parole.</span>}
              <div className="wz-card" style={{ background: "#F7F8FA", boxShadow: "none" }}>
                <b>{riepilogo(st.battute)}</b>
                <p className="wz-nota" style={{ margin: "4px 0 0" }}>«{f.nome}» sta fra {minuti(f.secondi.min)} e {minuti(f.secondi.max)}. Ora dura {minuti(tot)}.</p>
              </div>
              {f.ripresa && <span className="wz-nota">È una ripresa unica: le battute dei primi {f.ripresa.base} secondi sono la prima parte, il resto l'allungamento da {f.ripresa.allunga}. Nessuno stacco.</span>}
              {durata && <span className="wz-avviso">{durata}</span>}
            </aside>
          </div>
        )}

        {st.passo === 3 && (
          <div className="wz-due">
            <section style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div className="wz-riga"><span>La ricetta</span><span>{f.ricetta.chi}. {f.ricetta.dove}.</span></div>
              {f.controlli.map((c) => {
                const ops = opzioni(c.id, c.opzioni);
                return (
                  <div key={c.id} className="wz-riga" style={{ alignItems: "center" }}>
                    <span>{c.etichetta}</span>
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {ops.length === 0 && <span className="wz-nota">Nessun volto nel progetto: <Link href="/studio/avatar">crealo nello Studio</Link>, poi torna qui.</span>}
                      {ops.map((o) => <button key={o.valore} className={`wz-chip${st.scelte[c.id] === o.valore ? " on" : ""}`} onClick={() => fai({ t: "scelta", id: c.id, valore: o.valore })}>{o.etichetta}</button>)}
                      {c.id === "genere" && genere && (genere.avviso
                        ? <span className="wz-avviso" style={{ flexBasis: "100%" }}>{genere.avviso}</span>
                        : <span className="wz-nota" style={{ flexBasis: "100%" }}>{genere.nota}</span>)}
                    </span>
                  </div>
                );
              })}
              <div className="wz-riga"><span>Continuità</span><span>Stesso volto, stesso posto, stessa luce e voce in tutte le scene. Poi ogni clip la cambi da sola.</span></div>
            </section>
            <aside style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="wz-kicker">B-roll (inserti sopra la persona)</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {BROLL.map((x) => <button key={x.id} className={`wz-chip${st.broll === x.id ? " on" : ""}`} aria-pressed={st.broll === x.id} title={x.testo} onClick={() => fai({ t: "broll", broll: x.id })}>{x.nome}</button>)}
                </div>
                <span className="wz-nota">{BROLL.find((x) => x.id === st.broll)?.testo} Gli inserti si fanno con grafiche in codice o col tuo girato: non si pagano come clip.</span>
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                  <input type="checkbox" checked={st.sottotitoli} onChange={(e) => fai({ t: "sottotitoli", on: e.target.checked })} style={{ width: "auto" }} /> Con i sottotitoli
                </label>
              </div>
              <div className="wz-card" style={{ boxShadow: "none", background: "#F7F8FA" }}>
                <span className="wz-kicker">Prova prima di pagare la ripresa</span>
                <p className="wz-nota" style={{ margin: "4px 0 8px" }}>{PROVE_N} immagini di prova: scegli quella che fa da primo fotogramma.</p>
                {!prove.chiedi && !prove.op && <button className="wz-btn chiaro piccolo" onClick={preventivoProve} disabled={!st.scelte.volto}>Genera {PROVE_N} immagini di prova</button>}
                {!st.scelte.volto && <span className="wz-nota"> Prima scegli il volto.</span>}
                {prove.chiedi && (
                  <div role="alertdialog" aria-label="Conferma la spesa" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <b>{euro(prove.euro ?? 0)}</b>
                    <button className="wz-btn piccolo" onClick={generaProve}>Sì, genera</button>
                    <button className="wz-btn chiaro piccolo" onClick={() => setProve((p) => ({ ...p, chiedi: false }))}>No</button>
                  </div>
                )}
                {prove.inVolo > 0 && <span className="wz-nota" role="status">Sto generando… ancora {prove.inVolo}.</span>}
                {prove.pronte.length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 8 }}>
                    {prove.pronte.map((x) => (
                      <button key={x.id} aria-pressed={st.guidaImg?.id === x.id} aria-label={`Usa la prova ${x.id}`} onClick={() => fai({ t: "guidaImg", img: st.guidaImg?.id === x.id ? null : x })}
                        style={{ padding: 0, border: st.guidaImg?.id === x.id ? "3px solid #1D4ED8" : "1px solid #E5E7EB", borderRadius: 8, overflow: "hidden", background: "none" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={x.url} alt="" style={{ width: "100%", display: "block" }} />
                      </button>
                    ))}
                  </div>
                )}
                {st.guidaImg && <span className="wz-nota">Questa sarà il primo fotogramma della ripresa.</span>}
              </div>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span className="wz-kicker">Il nome dell'ad</span>
                <input value={st.nome} onChange={(e) => fai({ t: "nome", nome: e.target.value })} placeholder="SDM · persona che parla · 1" />
              </label>
              <div>
                <span className="wz-kicker">Il riepilogo</span>
                <div className="wz-righe">
                  {[["Parte da", sums[0]], ["Formato", sums[1]], ["Copy", sums[2]], ...(f.ripresa
                    ? [["Scene", `2: la ripresa (${f.ripresa.base} s) e l'allungamento (${f.ripresa.allunga} s)`], ["Durata", `${f.ripresa.base + f.ripresa.allunga} s di clip; il parlato ne occupa circa ${minuti(tot)}`]]
                    : [["Scene", `${st.battute.length}, una per battuta`]])].map(([k, v]) => (
                    <div key={k} className="wz-riga" style={{ gridTemplateColumns: "80px minmax(0,1fr)" }}><span>{k}</span><span>{v}</span></div>
                  ))}
                </div>
              </div>
              <div className="wz-card" style={{ background: "#F5F8FF", boxShadow: "none" }}>
                <b>Circa {euro(f.costoMisurato)} a video</b>
                <p className="wz-nota" style={{ margin: "4px 0 0" }}>{f.ripresa ? `Ripresa ${f.ripresa.base} s più allungamento ${f.ripresa.allunga} s con Gemini Omni, come l'ad approvata. Il fotogramma di partenza si paga a parte, pochi centesimi.` : "Misurato sull'ultima ad vera di questo formato."} Creare l'ad non spende niente: ogni clip ti mostra il suo costo prima di farla.</p>
              </div>
            </aside>
          </div>
        )}

        {errore && <span className="wz-errore" role="alert">{errore}</span>}
        {caricando && <span className="wz-nota" role="status">{caricando}</span>}
        {lavoro && <span className="wz-nota" role="status">{lavoro}</span>}

        <div className="wz-piedeguida">
          {st.passo > 0 && <button className="wz-btn chiaro" onClick={() => { setModifica(-1); fai({ t: "indietro" }); }}>Indietro</button>}
          <span className="spazio" />
          {ferma && <span className="wz-nota">{ferma}</span>}
          {st.passo < 3 && <button className="wz-btn" disabled={!!ferma || !!caricando} onClick={() => { setModifica(-1); fai({ t: "avanti" }); }}>{["Avanti: il formato", "Avanti: il copy", "Avanti: chi e dove"][st.passo]}</button>}
          {(st.passo === 3 || st.libero) && (
            <button className="wz-btn blu" disabled={creando || !!(st.passo === 3 ? bloccoSim : bloccoTotale(st))}
              onClick={() => { if (st.passo === 3 && (mancanti.length || !st.nome.trim())) setPopup(true); else crea(); }}>
              {creando ? "Creo l'ad…" : "Crea l'ad e apri le scene · 0 €"}
            </button>
          )}
        </div>
      </section>
      {popup && (
        <div role="dialog" aria-modal="true" aria-label="Prima di proseguire" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,.4)", display: "grid", placeItems: "center", zIndex: 50 }}>
          <div className="wz-card" style={{ maxWidth: 460, width: "92%", display: "flex", flexDirection: "column", gap: 12, padding: 24 }}>
            <h2 style={{ margin: 0 }}>Prima di proseguire, ti manca questo</h2>
            <div className="wz-righe">
              {mancanti.map((m) => <div key={m.id} className="wz-riga"><span>{m.etichetta}</span><span>{nomi[m.valore] ?? m.valore} <small className="wz-nota">· {m.perche}</small></span></div>)}
              {!st.nome.trim() && <div className="wz-riga"><span>Nome</span><span>{nomeProposto}</span></div>}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="wz-btn chiaro" onClick={() => setPopup(false)}>Scelgo io</button>
              <button className="wz-btn blu" onClick={() => {
                fai({ t: "scelte", scelte: Object.fromEntries(mancanti.map((m) => [m.id, m.valore])) });
                if (!st.nome.trim()) fai({ t: "nome", nome: nomeProposto });
                setPopup(false);
              }}>Te le creo io</button>
            </div>
            <span className="wz-nota">Poi controlli e premi «Crea l'ad»: finché non crei, non si spende niente.</span>
          </div>
        </div>
      )}
    </div>
  );
}

export type { StatoGuida };
