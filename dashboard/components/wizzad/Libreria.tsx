"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { AdInElenco, VoceLibreria } from "@/lib/wizzad/dati";
import { CARTELLE, cartellaDi, conVestito, durata, filtra, nomeRicetta, ORIGINI, origineDi, senzaScheda, tagVisibili, vestitoDi, type Origine, type Parla } from "@/lib/wizzad/libreria";
import { TIPOLOGIE } from "@/lib/studio/libreria";
import { formato } from "@/lib/wizzad/formati";

const NOME_ORIGINE: Record<string, string> = { girato: "Girato", ia: "Fatto con l'IA", studio: "Riferimento, solo studio", altro: "Altro" };
const codice = (id: number) => `CLP-${String(id).padStart(3, "0")}`;

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

/** Misure e durata le legge il browser dal video: il server non le inventa. */
function misura(file: File): Promise<{ durata_s: number; larghezza: number; altezza: number } | null> {
  return new Promise((ok) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { ok({ durata_s: v.duration, larghezza: v.videoWidth, altezza: v.videoHeight }); URL.revokeObjectURL(v.src); };
    v.onerror = () => ok(null);
    v.src = URL.createObjectURL(file);
  });
}

type Scena = { id: number; idx: number; speech: string | null; video_url: string | null };

/** «Usala in un'ad»: scegli l'ad e la scena, la clip ci entra a 0 €. */
function UsaInUnAd({ clip, ads, chiudi }: { clip: VoceLibreria; ads: AdInElenco[]; chiudi: () => void }) {
  const router = useRouter();
  const [ad, setAd] = useState<number | null>(null);
  const [scene, setScene] = useState<Scena[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  async function scegliAd(id: number) {
    setAd(id); setScene(null); setErrore(null);
    const r = await fetch(`/api/wizzad/usa?ad=${id}`);
    const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
    if (!j.ok) setErrore(j.error ?? "Non riesco a leggere le scene."); else setScene(j.scene);
  }
  async function usa(sceneId: number) {
    setErrore(null); setMsg("Metto la clip nella scena…");
    const j = await post("/api/wizzad/usa", { asset_id: clip.id, scene_id: sceneId });
    if (!j.ok) { setMsg(null); setErrore(j.error ?? "Non è entrata."); return; }
    setMsg("Fatto: la clip è nella scena. Costo 0 €."); router.refresh();
  }
  return (
    <div className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span className="wz-kicker">Usala in un'ad · costo 0 €</span>
      {ads.length === 0 ? <span className="wz-nota">Non c'è ancora nessuna ad. <Link href="/wizzad/ad-video">Fai la prima</Link>.</span> : (
        <select aria-label="Scegli l'ad" value={ad ?? ""} onChange={(e) => e.target.value && scegliAd(Number(e.target.value))}>
          <option value="">Scegli l'ad…</option>
          {ads.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      )}
      {ad != null && scene === null && !errore && <span className="wz-nota">Leggo le scene…</span>}
      {scene && scene.length === 0 && <span className="wz-nota">Quest'ad non ha scene.</span>}
      {scene?.map((x) => (
        <button key={x.id} className="wz-btn piccolo" style={{ justifyContent: "flex-start", textAlign: "left" }} onClick={() => usa(x.id)}>
          Scena {x.idx + 1}{x.video_url ? " (ha già una clip: la sostituisci)" : ""} · {(x.speech ?? "").slice(0, 50) || "senza battuta"}
        </button>
      ))}
      {errore && <span className="wz-errore" role="alert">{errore}</span>}
      {msg && <span className="wz-nota" role="status">{msg}</span>}
      <button className="wz-chip" style={{ alignSelf: "flex-start" }} onClick={chiudi}>Chiudi</button>
    </div>
  );
}

/** La scheda di una clip: quello che serve a ritrovarla e a sapere se si può riusare. */
function Scheda({ s, ads, salva }: { s: VoceLibreria; ads: AdInElenco[]; salva: (id: number, campi: Record<string, unknown>, locale: Partial<VoceLibreria>) => Promise<string | null> }) {
  const [titolo, setTitolo] = useState(s.titolo ?? "");
  const [tipologia, setTipologia] = useState(s.tipologia ?? "");
  const [soggetto, setSoggetto] = useState(s.soggetto ?? "");
  const [vestito, setVestito] = useState(vestitoDi(s.tag));
  const [luogo, setLuogo] = useState(s.luogo ?? "");
  const [copione, setCopione] = useState(s.copione ?? "");
  const [parla, setParla] = useState<string>(s.parlato == null ? "" : s.parlato ? "si" : "no");
  const [msg, setMsg] = useState<string | null>(null);
  const [uso, setUso] = useState(false);
  const studio = origineDi(s.source) === "studio" || s.diritti === "solo_studio";
  const cod = codice(s.id);

  async function invia() {
    setMsg("Salvo…");
    const tag = conVestito(s.tag, vestito);
    const parlato = parla === "" ? null : parla === "si";
    const e = await salva(s.id, { titolo, tipologia, soggetto, luogo, copione, tag, parlato },
      { titolo: titolo.trim() || null, tipologia: tipologia || null, soggetto: soggetto.trim() || null, luogo: luogo.trim() || null, copione: copione.trim() || null, tag, parlato });
    setMsg(e ? `Non salvata: ${e}` : "Salvata.");
  }

  return (
    <>
      <b>{s.titolo || cod}</b>
      <span className="wz-nota">{[s.titolo ? cod : null, s.durata_s != null ? durata(s.durata_s) : null, NOME_ORIGINE[origineDi(s.source)]].filter(Boolean).join(" · ")}</span>
      {s.kind === "audio" && <audio src={s.url} controls style={{ width: "100%" }} />}
      <label className="wz-nota">Nome<input type="text" value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder={cod} /></label>
      <label className="wz-nota">Cartella
        <select value={tipologia} onChange={(e) => setTipologia(e.target.value)}>
          <option value="">Da classificare</option>
          {TIPOLOGIE.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
      <label className="wz-nota">Parla?
        <select value={parla} onChange={(e) => setParla(e.target.value)}>
          <option value="">Non lo so</option><option value="si">Sì, qualcuno parla</option><option value="no">No, è muta</option>
        </select>
      </label>
      <label className="wz-nota">Chi parla o chi si vede<input type="text" value={soggetto} onChange={(e) => setSoggetto(e.target.value)} placeholder="Max, una ragazza, le mani…" /></label>
      <label className="wz-nota">Come è vestito<input type="text" value={vestito} onChange={(e) => setVestito(e.target.value)} placeholder="camicia blu, felpa grigia" /></label>
      <label className="wz-nota">Dove<input type="text" value={luogo} onChange={(e) => setLuogo(e.target.value)} placeholder="ufficio, cucina, lavagna" /></label>
      <label className="wz-nota">Cosa dice<textarea rows={3} value={copione} onChange={(e) => setCopione(e.target.value)} placeholder="Le parole che dice, una dopo l'altra" /></label>
      {tagVisibili(s.tag).length > 0 && <span className="wz-nota">Etichette: {tagVisibili(s.tag).join(", ")}</span>}
      <button className="wz-btn piccolo" style={{ alignSelf: "flex-start" }} onClick={invia}>Salva la scheda</button>
      {msg && <span className="wz-nota" role="status">{msg}</span>}
      {studio
        ? <span className="wz-avviso">Materiale di studio: non va mai in onda.</span>
        : s.kind === "video" && (uso ? <UsaInUnAd clip={s} ads={ads} chiudi={() => setUso(false)} /> : <button className="wz-btn piccolo" style={{ alignSelf: "flex-start" }} onClick={() => setUso(true)}>Usala in un'ad</button>)}
      {s.project_id && <Link href={`/wizzad/ad/${s.project_id}`} style={{ fontSize: 13 }}>Apri l'ad da cui viene</Link>}
    </>
  );
}

export default function Libreria({ voci: vociBase, ads }: { voci: VoceLibreria[]; ads: AdInElenco[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"girato" | "ads" | "ricette">("girato");
  const [parla, setParla] = useState<Parla>("tutte");
  const [daSchedare, setDaSchedare] = useState(false);
  const [leggi, setLeggi] = useState(true);
  const [mod, setMod] = useState<Record<number, Partial<VoceLibreria>>>({});
  const [ricette, setRicette] = useState<Record<number, AdInElenco["ricetta"]>>({});
  const [cartella, setCartella] = useState("tutte");
  const [origine, setOrigine] = useState<Origine>("tutte");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number | null>(vociBase[0]?.id ?? null);
  const [stato, setStato] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const voci = useMemo(() => vociBase.map((v) => ({ ...v, ...mod[v.id] })), [vociBase, mod]);
  const visibili = useMemo(() => filtra(voci, { cartella, origine, q, parla }).filter((v) => !daSchedare || senzaScheda(v)), [voci, cartella, origine, q, parla, daSchedare]);
  const nDaSchedare = voci.filter(senzaScheda).length;
  const ricettaDi = (a: AdInElenco) => (a.id in ricette ? ricette[a.id] : a.ricetta);
  const conRicetta = ads.filter((a) => ricettaDi(a));
  const conta = (id: string) => voci.filter((v) => cartellaDi(v.tipologia) === id).length;
  const s = voci.find((v) => v.id === sel) ?? null;

  async function caricaUno(file: File): Promise<string | null> {
    try {
      const m = await misura(file);
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name, content_type: file.type || "video/mp4" });
      if (!firma.ok) throw new Error(firma.error ?? "caricamento non riuscito");
      const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
      if (!su.ok) throw new Error(`archivio HTTP ${su.status}`);
      const pub = await post("/api/studio/upload", { azione: "url_pubblico", path: firma.path });
      if (!pub.ok) throw new Error(pub.error ?? "indirizzo non disponibile");
      const r = await post("/api/studio/libreria", { azione: "registra_video", url: pub.url, titolo: file.name.replace(/\.[a-z0-9]+$/i, ""), titolo_da_file: true, trascrivi: leggi, ...(m ?? {}) });
      if (!r.ok) throw new Error(r.error ?? "registrazione non riuscita");
      return r.avviso ?? null;
    } catch (e) {
      return `«${file.name}» non è entrato: ${e instanceof Error ? e.message : "errore"}.`;
    }
  }

  /** Più file, o una cartella intera: uno alla volta, con l'avanzamento e gli esiti uno per uno. */
  async function carica(elenco: FileList | null) {
    const file = Array.from(elenco ?? []).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
    if (!file.length) { setErrore("Non ho trovato video: scegli file mp4 o mov."); return; }
    setErrore(null);
    const problemi: string[] = [];
    for (let i = 0; i < file.length; i++) {
      setStato(`Carico ${i + 1} di ${file.length}: «${file[i].name}»…`);
      const p = await caricaUno(file[i]);
      if (p) problemi.push(p);
    }
    setStato(null); router.refresh();
    if (problemi.length) setErrore(problemi.join(" "));
  }

  async function salvaScheda(id: number, campi: Record<string, unknown>, locale: Partial<VoceLibreria>): Promise<string | null> {
    const r = await post("/api/studio/libreria", { azione: "aggiorna", id, ...campi });
    if (!r.ok) return r.error ?? "errore";
    setMod((m) => ({ ...m, [id]: { ...m[id], ...locale } }));
    router.refresh();
    return null;
  }

  async function ricetta(a: AdInElenco, azione: "salva" | "togli") {
    setErrore(null);
    const r = await post("/api/wizzad/ricetta", { ad_id: a.id, azione, nome: nomeRicetta(undefined, a.name) });
    if (!r.ok) { setErrore(r.error ?? "Non riesco a salvare la ricetta."); return; }
    setRicette((x) => ({ ...x, [a.id]: r.ricetta }));
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <h1>Libreria</h1>
        <div className="wz-fasi" role="tablist" aria-label="Cosa guardi">
          <button role="tab" aria-selected={tab === "girato"} className={`wz-fase${tab === "girato" ? " on" : ""}`} onClick={() => setTab("girato")}>Tutto il girato · {voci.length}</button>
          <button role="tab" aria-selected={tab === "ads"} className={`wz-fase${tab === "ads" ? " on" : ""}`} onClick={() => setTab("ads")}>Le ads · {ads.length}</button>
          <button role="tab" aria-selected={tab === "ricette"} className={`wz-fase${tab === "ricette" ? " on" : ""}`} onClick={() => setTab("ricette")}>Ricette · {conRicetta.length}</button>
          <button role="tab" className="wz-fase" disabled title="Arriva con le varianti">Pezzi delle ads</button>
        </div>
        <span style={{ flex: 1 }} />
        {tab === "girato" && <>
          <input type="search" aria-label="Cerca nella libreria" placeholder="Cerca: «lavagna», «Max», «camicia»" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
          <label className="wz-btn" style={{ cursor: "pointer" }}>Carica<input type="file" accept="video/*" multiple hidden onChange={(e) => { carica(e.target.files); e.target.value = ""; }} /></label>
          <label className="wz-chip" style={{ cursor: "pointer" }} title="Scegli una cartella del computer: entrano tutti i video che contiene">Da una cartella<input type="file" accept="video/*" multiple hidden {...({ webkitdirectory: "" } as object)} onChange={(e) => { carica(e.target.files); e.target.value = ""; }} /></label>
        </>}
      </div>
      {errore && <span className="wz-errore" role="alert">{errore}</span>}
      {stato && <span className="wz-nota" role="status">{stato}</span>}

      {tab === "girato" && (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className="wz-nota">Da dove viene</span>
            {ORIGINI.map((o) => <button key={o.id} className={`wz-chip${origine === o.id ? " on" : ""}`} onClick={() => setOrigine(o.id)}>{o.etichetta}</button>)}
            <span className="wz-nota" style={{ marginLeft: 10 }}>Parla</span>
            {([["tutte", "Tutte"], ["si", "Parlano"], ["no", "Mute"]] as [Parla, string][]).map(([id, et]) => <button key={id} className={`wz-chip${parla === id ? " on" : ""}`} onClick={() => setParla(id)}>{et}</button>)}
            {nDaSchedare > 0 && <button className={`wz-chip${daSchedare ? " on" : ""}`} onClick={() => setDaSchedare(!daSchedare)} title="Clip a cui manca il nome, chi si vede, se parlano o la cartella">Da schedare · {nDaSchedare}</button>}
            <label className="wz-nota" style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={leggi} onChange={(e) => setLeggi(e.target.checked)} style={{ width: "auto" }} />Quando carichi, scrivi cosa dicono</label>
          </div>
          <div className="wz-lib">
            <nav className="wz-cartelle" aria-label="Cartelle">
              <button className={`wz-cartella${cartella === "tutte" ? " on" : ""}`} onClick={() => setCartella("tutte")}><span>Tutto il girato</span><span>{voci.length}</span></button>
              {CARTELLE.filter((c) => conta(c.id) > 0 || c.id === "da_classificare").map((c) => (
                <button key={c.id} className={`wz-cartella${cartella === c.id ? " on" : ""}`} onClick={() => setCartella(c.id)}><span>{c.nome}</span><span>{conta(c.id)}</span></button>
              ))}
              <span className="wz-nota" style={{ padding: "10px" }}>Le cartelle seguono la tipologia della clip: cambi la tipologia, la clip cambia cartella.</span>
            </nav>
            <section>
              {visibili.length === 0
                ? <p className="wz-nota">{voci.length === 0 ? "La Libreria è vuota. Carica il primo girato: le clip già girate costano zero." : "Niente qui con questi filtri."}</p>
                : (
                  <div className="wz-clips">
                    {visibili.map((v) => (
                      <button key={v.id} className={`wz-clip${v.id === sel ? " on" : ""}`} onClick={() => setSel(v.id)}>
                        <div className="foto">
                          {v.kind === "image" ? <img src={v.url} alt="" loading="lazy" /> : v.kind === "video" ? <video src={`${v.url}#t=0.5`} preload="metadata" muted playsInline /> : <em className="wz-audio" aria-hidden="true">♪ Audio</em>}
                          {v.durata_s != null && <span>{durata(v.durata_s)}</span>}
                        </div>
                        <b>{v.titolo || codice(v.id)}</b>
                        <small>{v.titolo ? `${codice(v.id)} · ` : ""}{NOME_ORIGINE[origineDi(v.source)]}</small>
                      </button>
                    ))}
                  </div>
                )}
            </section>
            <aside className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="wz-kicker">Scheda</span>
              {!s ? <span className="wz-nota">Scegli una clip.</span> : <Scheda key={s.id} s={s} ads={ads} salva={salvaScheda} />}
            </aside>
          </div>
        </>
      )}

      {tab === "ads" && (
        ads.length === 0
          ? <p className="wz-nota">Ancora nessuna ad. <Link href="/wizzad/ad-video">Fai la prima</Link>.</p>
          : (
            <div className="wz-riprendi">
              {ads.map((a) => (
                <div key={a.id} className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <Link href={`/wizzad/ad/${a.id}`}><b style={{ fontSize: 14 }}>{a.name}</b></Link>
                  <span className="wz-nota">{a.formato ? formato(a.formato).nome : "Dallo Studio"} · {a.pronte}/{a.scene} scene pronte</span>
                  <span className="wz-barretta"><span style={{ width: `${a.scene ? Math.round((a.pronte / a.scene) * 100) : 0}%` }} /></span>
                  {a.formato && (ricettaDi(a)
                    ? <span className="wz-nota">Nel libro delle ricette · <button className="wz-chip" onClick={() => ricetta(a, "togli")}>Toglila</button></span>
                    : <button className="wz-chip" style={{ alignSelf: "flex-start" }} onClick={() => ricetta(a, "salva")} title="Formato e scelte di quest'ad diventano un modello da riusare">Salva come ricetta</button>)}
                </div>
              ))}
            </div>
          )
      )}

      {tab === "ricette" && (
        conRicetta.length === 0
          ? <p className="wz-nota">Nessuna ricetta ancora. Quando un'ad riesce, aprila in «Le ads» e premi «Salva come ricetta»: la prossima parte da lì.</p>
          : (
            <div className="wz-riprendi">
              {conRicetta.map((a) => (
                <div key={a.id} className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <b style={{ fontSize: 14 }}>{ricettaDi(a)?.nome}</b>
                  <span className="wz-nota">{a.formato ? formato(a.formato).nome : "Dallo Studio"} · da «{a.name}»</span>
                  <span style={{ display: "flex", gap: 8 }}>
                    <Link className="wz-btn piccolo" href="/wizzad/ad-video">Fanne una nuova</Link>
                    <Link className="wz-chip" href={`/wizzad/ad/${a.id}`}>Guarda l'ad</Link>
                    <button className="wz-chip" onClick={() => ricetta(a, "togli")}>Toglila</button>
                  </span>
                </div>
              ))}
            </div>
          )
      )}
    </>
  );
}
