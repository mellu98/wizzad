"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { AdInElenco, VoceLibreria } from "@/lib/wizzad/dati";
import { CARTELLE, cartellaDi, durata, filtra, ORIGINI, origineDi, type Origine } from "@/lib/wizzad/libreria";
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

export default function Libreria({ voci, ads }: { voci: VoceLibreria[]; ads: AdInElenco[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"girato" | "ads">("girato");
  const [cartella, setCartella] = useState("tutte");
  const [origine, setOrigine] = useState<Origine>("tutte");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number | null>(voci[0]?.id ?? null);
  const [stato, setStato] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const visibili = useMemo(() => filtra(voci, { cartella, origine, q }), [voci, cartella, origine, q]);
  const conta = (id: string) => voci.filter((v) => cartellaDi(v.tipologia) === id).length;
  const s = voci.find((v) => v.id === sel) ?? null;

  async function carica(file: File) {
    setErrore(null); setStato(`Carico «${file.name}»…`);
    try {
      const m = await misura(file);
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name, content_type: file.type || "video/mp4" });
      if (!firma.ok) throw new Error(firma.error ?? "caricamento non riuscito");
      const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
      if (!su.ok) throw new Error(`archivio HTTP ${su.status}`);
      const pub = await post("/api/studio/upload", { azione: "url_pubblico", path: firma.path });
      if (!pub.ok) throw new Error(pub.error ?? "indirizzo non disponibile");
      const r = await post("/api/studio/libreria", { azione: "registra_video", url: pub.url, titolo: file.name.replace(/\.[a-z0-9]+$/i, ""), titolo_da_file: true, ...(m ?? {}) });
      if (!r.ok) throw new Error(r.error ?? "registrazione non riuscita");
      setStato(null); router.refresh();
    } catch (e) {
      setStato(null); setErrore(`Non si è caricato: ${e instanceof Error ? e.message : "errore"}.`);
    }
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <h1>Libreria</h1>
        <div className="wz-fasi" role="tablist" aria-label="Cosa guardi">
          <button role="tab" aria-selected={tab === "girato"} className={`wz-fase${tab === "girato" ? " on" : ""}`} onClick={() => setTab("girato")}>Tutto il girato · {voci.length}</button>
          <button role="tab" aria-selected={tab === "ads"} className={`wz-fase${tab === "ads" ? " on" : ""}`} onClick={() => setTab("ads")}>Le ads · {ads.length}</button>
          <button role="tab" className="wz-fase" disabled title="Arriva con le varianti">Pezzi delle ads</button>
        </div>
        <span style={{ flex: 1 }} />
        {tab === "girato" && <>
          <input type="search" aria-label="Cerca nella libreria" placeholder="Cerca: «lavagna»" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
          <label className="wz-btn" style={{ cursor: "pointer" }}>Carica<input type="file" accept="video/*" hidden onChange={(e) => { const x = e.target.files?.[0]; if (x) carica(x); }} /></label>
        </>}
      </div>
      {errore && <span className="wz-errore" role="alert">{errore}</span>}
      {stato && <span className="wz-nota" role="status">{stato}</span>}

      {tab === "girato" && (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className="wz-nota">Da dove viene</span>
            {ORIGINI.map((o) => <button key={o.id} className={`wz-chip${origine === o.id ? " on" : ""}`} onClick={() => setOrigine(o.id)}>{o.etichetta}</button>)}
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
              {!s ? <span className="wz-nota">Scegli una clip.</span> : (
                <>
                  <b>{s.titolo || codice(s.id)}</b>
                  <span className="wz-nota">{[s.titolo ? codice(s.id) : null, s.durata_s != null ? durata(s.durata_s) : null].filter(Boolean).join(" · ") || "—"}</span>
                  <div className="wz-righe">
                    {[["Cartella", CARTELLE.find((c) => c.id === cartellaDi(s.tipologia))?.nome ?? "—"], ["Da dove viene", NOME_ORIGINE[origineDi(s.source)]],
                      ["Parla", s.parlato == null ? "—" : s.parlato ? "Sì" : "No"], ["Luogo", s.luogo ?? "—"], ["Cosa dice", s.copione ?? "—"],
                      ["Aggiunta il", new Date(s.created_at).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })]].map(([k, v]) => (
                      <div key={k} className="wz-riga" style={{ gridTemplateColumns: "92px minmax(0,1fr)" }}><span>{k}</span><span>{v}</span></div>
                    ))}
                  </div>
                  {s.kind === "audio" && <audio src={s.url} controls style={{ width: "100%" }} />}
                  {origineDi(s.source) === "studio"
                    ? <span className="wz-avviso">Materiale di studio: non va mai in onda.</span>
                    : <Link className="wz-btn piccolo" href="/wizzad/ad-video" style={{ alignSelf: "flex-start" }}>Usala in un'ad</Link>}
                  {s.project_id && <Link href={`/wizzad/ad/${s.project_id}`} style={{ fontSize: 13 }}>Apri l'ad da cui viene</Link>}
                </>
              )}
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
                <Link key={a.id} href={`/wizzad/ad/${a.id}`} className="wz-card">
                  <b style={{ fontSize: 14 }}>{a.name}</b>
                  <span className="wz-nota">{a.formato ? formato(a.formato).nome : "Dallo Studio"} · {a.pronte}/{a.scene} scene pronte</span>
                  <span className="wz-barretta"><span style={{ width: `${a.scene ? Math.round((a.pronte / a.scene) * 100) : 0}%` }} /></span>
                </Link>
              ))}
            </div>
          )
      )}
    </>
  );
}
