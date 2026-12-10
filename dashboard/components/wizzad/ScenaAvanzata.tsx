"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Ad } from "@/lib/wizzad/dati";
import type { ScenaUI } from "@/lib/wizzad/scene";
import { euro } from "@/lib/wizzad/conto";
import { EMOZIONI } from "@/lib/studio/emozioni";
import {
  azioniClip, costoCandidati, istruzioneRegia, pianoDivisione, regiaDaProporre, CANDIDATI_MAX, CANDIDATI_MIN,
  type AzioneClip,
} from "@/lib/wizzad/scene-avanzate";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

/** L'invito a rifare la regia dopo un cambio (D6): lo apre chi ha cambiato battuta, emozione o riferimento. */
export type Invito = { scena_id: number; perche: string } | null;

/**
 * Le azioni avanzate su UNA scena (pacchetto «Scene avanzate»): dividi, B-roll,
 * sfondo, azione, durata, regia, emozione, riferimento e i fotogrammi da
 * scegliere. Ogni cosa dichiara cosa tocca e quanto costa; nessuna tocca le
 * altre scene, e solo i fotogrammi candidati spendono (con conferma sul prezzo).
 */
export default function ScenaAvanzata({ ad, sc, ripresa, invito, setInvito, bloccato }: {
  ad: Ad; sc: ScenaUI; ripresa: boolean; invito: Invito; setInvito: (i: Invito) => void; bloccato: boolean;
}) {
  const router = useRouter();
  const vecchia = !ad.wizzad;
  const [aperta, setAperta] = useState<AzioneClip["id"] | null>(null);
  const [testo, setTesto] = useState("");
  const [regia, setRegia] = useState<string | null>(null);
  const [occupato, setOccupato] = useState<string | null>(null);
  const [esito, setEsito] = useState<{ ok: boolean; testo: string } | null>(null);
  const [nRef, setNRef] = useState("");
  const [nCand, setNCand] = useState(CANDIDATI_MIN);
  const [prevCand, setPrevCand] = useState<{ euro: number | null; euro_uno: number | null } | null>(null);

  const cand = ad.candidati[sc.id] ?? [];
  const inCorso = ad.jobs.some((j) => j.scene_id === sc.id && j.kind === "image" && (j.status === "running" || j.status === "queued"));

  useEffect(() => { setAperta(null); setTesto(""); setRegia(null); setEsito(null); setPrevCand(null); }, [sc.id]);
  // Mentre i fotogrammi candidati lavorano la pagina si rilegge da sola.
  useEffect(() => {
    if (!inCorso) return;
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [inCorso, router]);

  const azioni = azioniClip(sc, { ripresa, vecchia });
  const divisione = aperta === "dividi" ? pianoDivisione(sc) : null;
  const fine = (ok: boolean, t: string) => { setEsito({ ok, testo: t }); setOccupato(null); };

  async function azione(a: AzioneClip) {
    setEsito(null); setRegia(null); setTesto("");
    if (a.id === "corta" || a.id === "lunga") {
      setOccupato("Cambio la durata…");
      const r = await post("/api/wizzad/scena", { azione: "durata", scena_id: sc.id, verso: a.id });
      if (!r.ok) return fine(false, r.error ?? "Non è cambiata.");
      fine(true, `Ora dura ${r.durata} s.${r.avviso ? ` ${r.avviso}` : ""}${r.clipVecchia ? " La clip fatta è di prima: rifalla se vuoi che duri così." : ""}`);
      router.refresh(); return;
    }
    setAperta(aperta === a.id ? null : a.id);
  }

  async function dividi() {
    setOccupato("Divido la scena…");
    const r = await post("/api/wizzad/scena", { azione: "dividi", scena_id: sc.id });
    if (!r.ok) return fine(false, r.error ?? "Non si è divisa.");
    setAperta(null); fine(true, `Divisa in due. ${r.nota}`); router.refresh();
  }

  async function broll() {
    setOccupato("Aggiungo il B-roll…");
    const r = await post("/api/wizzad/scena", { azione: "broll", scena_id: sc.id, cosa: testo });
    if (!r.ok) return fine(false, r.error ?? "Non si è aggiunto.");
    setAperta(null); setTesto(""); fine(true, r.nota); router.refresh();
  }

  async function proponi(istruzione: string) {
    setOccupato("La regia sta pensando…");
    const r = await post("/api/wizzad/scena", { azione: "proponi_regia", scena_id: sc.id, istruzione });
    setOccupato(null);
    if (!r.ok) return fine(false, r.error ?? "La regia non è arrivata.");
    setRegia(r.regia); setEsito(null);
  }

  async function salvaRegia() {
    if (!regia) return;
    setOccupato("Salvo la regia…");
    const r = await post("/api/wizzad/scena", { azione: "salva_regia", scena_id: sc.id, regia });
    if (!r.ok) return fine(false, r.error ?? "Non si è salvata.");
    setRegia(null); setAperta(null); setTesto(""); setInvito(null);
    fine(true, `Regia salvata a 0 €.${r.nota ? ` ${r.nota}` : ""}`); router.refresh();
  }

  // Emozione e riferimento passano dalla stessa rotta di salvataggio dello Studio;
  // il cambio apre l'invito a rifare la regia (D6).
  async function salva(patch: { mood?: string | null; ref_urls?: string[] }) {
    setEsito(null);
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: sc.id, ...patch });
    if (!r.ok) return fine(false, r.error ?? "Non si è salvato.");
    const inv = regiaDaProporre({
      prima: { speech: sc.speech, prompt: sc.prompt, direttive: sc.direttive, mood: sc.mood ?? null, avatar_id: sc.avatar_id ?? null, ref_urls: sc.ref_urls ?? [] },
      dopo: patch,
    });
    if (inv.proponi && inv.perche) setInvito({ scena_id: sc.id, perche: inv.perche });
    router.refresh();
  }

  async function chiediCandidati(n: number) {
    setNCand(n); setPrevCand(null); setEsito(null);
    const r = await post("/api/wizzad/candidati", { azione: "preventivo", scena_id: sc.id, n });
    if (!r.ok) return fine(false, r.error ?? "Preventivo non disponibile.");
    setPrevCand({ euro: r.euro, euro_uno: r.euro_uno });
  }
  async function faiCandidati() {
    if (!prevCand || prevCand.euro == null) return;
    setOccupato("Partono i fotogrammi…");
    const r = await post("/api/wizzad/candidati", { azione: "genera", scena_id: sc.id, n: nCand, conferma_euro: prevCand.euro });
    setPrevCand(null);
    if (!r.ok) return fine(false, r.error ?? "Non sono partiti.");
    fine(true, `Partiti ${r.partiti} fotogrammi su ${r.chiesti}.${r.avviso ? ` ${r.avviso}` : ""} Arrivano qui sotto da soli.`); router.refresh();
  }
  async function tieni(assetId: number) {
    setOccupato("Tengo questo…");
    const r = await post("/api/wizzad/candidati", { azione: "tieni", scena_id: sc.id, asset_id: assetId });
    if (!r.ok) return fine(false, r.error ?? "Non si è salvato.");
    fine(true, `Questo è il fotogramma della scena.${r.clipVecchia ? " La clip fatta parte da quello di prima: rifalla per allinearla." : ""}`); router.refresh();
  }

  const invitoQui = invito && invito.scena_id === sc.id ? invito : null;
  const off = !!occupato || bloccato;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, borderTop: "1px solid var(--line, #E6E8EC)", paddingTop: 14 }}>
      {invitoQui && (
        <div className="wz-preventivo" role="status">
          <span>{invitoQui.perche}</span><span style={{ flex: 1 }} />
          <button className="wz-btn chiaro piccolo" onClick={() => setInvito(null)}>No, lascia</button>
          <button className="wz-btn blu piccolo" disabled={off} onClick={() => proponi("")}>Riscrivi la regia</button>
        </div>
      )}

      <span className="wz-kicker">Cambia questa scena · 0 €</span>
      <div className="wz-azioni">
        {azioni.map((a) => (
          <button key={a.id} className={`wz-chip${aperta === a.id ? " on" : ""}`} disabled={!!a.motivo || off} title={a.motivo ?? undefined} onClick={() => azione(a)}>{a.etichetta}</button>
        ))}
      </div>
      {azioni.filter((a) => a.motivo).slice(0, 1).map((a) => <span key={a.id} className="wz-nota">{a.etichetta}: {a.motivo}</span>)}

      {aperta === "dividi" && divisione && !("errore" in divisione) && (
        <div className="wz-preventivo" style={{ alignItems: "flex-start", flexDirection: "column" }}>
          <span><b>Prima metà · {divisione.a.durata} s:</b> {divisione.a.speech}</span>
          <span><b>Seconda metà · {divisione.b.durata} s:</b> {divisione.b.speech}</span>
          <span className="wz-nota">I secondi si ricalcolano sulle parole: {divisione.secondiPrima} s → {divisione.secondiDopo} s. {divisione.nota}</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button className="wz-btn chiaro piccolo" onClick={() => setAperta(null)}>Annulla</button>
            <button className="wz-btn blu piccolo" disabled={off} onClick={dividi}>Dividi · 0 €</button>
          </span>
        </div>
      )}

      {aperta === "broll" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label className="wz-nota">Cosa deve mostrare il B-roll (una clip muta, sopra questa battuta)</label>
          <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Es. il grafico dei risultati che sale" aria-label="Cosa mostra il B-roll" />
          <span><button className="wz-btn piccolo" disabled={off || testo.trim().length < 6} onClick={broll}>Aggiungi · 0 €</button></span>
        </div>
      )}

      {(aperta === "sfondo" || aperta === "azione") && !regia && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label className="wz-nota">{aperta === "sfondo" ? "Dove deve svolgersi?" : "Cosa deve succedere?"}</label>
          <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={aperta === "sfondo" ? "Es. una cucina luminosa di mattina" : "Es. prende il telefono e guarda lo schermo"} aria-label="Cosa cambiare" />
          <span><button className="wz-btn piccolo" disabled={off || testo.trim().length < 4} onClick={() => proponi(istruzioneRegia(aperta, testo))}>Riscrivi la regia · 0 €</button></span>
        </div>
      )}

      {regia != null && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="wz-kicker">La regia proposta</span>
          <textarea rows={5} value={regia} onChange={(e) => setRegia(e.target.value)} aria-label="La regia proposta" />
          <span className="wz-nota">Rileggila e correggila: non è ancora salvata. Il fotogramma e la clip non cambiano finché non li rifai tu.</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button className="wz-btn chiaro piccolo" onClick={() => { setRegia(null); setInvito(null); }}>Scarta</button>
            <button className="wz-btn blu piccolo" disabled={off} onClick={salvaRegia}>Usa questa regia · 0 €</button>
          </span>
        </div>
      )}

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
          <span className="wz-kicker">Emozione del volto</span>
          <select value={sc.mood ?? ""} disabled={off || vecchia} onChange={(e) => salva({ mood: e.target.value || null })} aria-label="Emozione del volto">
            <option value="">Neutra</option>
            {EMOZIONI.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
        </label>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 200 }}>
          <span className="wz-kicker">Riferimento visivo (un logo, il pack)</span>
          {(sc.ref_urls ?? []).map((u) => (
            <span key={u} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
              <img src={u} alt="" width={28} height={28} style={{ objectFit: "cover", borderRadius: 6 }} />
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u}</span>
              <button className="wz-chip" disabled={off || vecchia} onClick={() => salva({ ref_urls: (sc.ref_urls ?? []).filter((x) => x !== u) })}>Togli</button>
            </span>
          ))}
          {(sc.ref_urls ?? []).length < 4 && (
            <span style={{ display: "flex", gap: 6 }}>
              <input value={nRef} onChange={(e) => setNRef(e.target.value)} placeholder="Indirizzo dell'immagine (https://…)" aria-label="Indirizzo del riferimento" style={{ flex: 1 }} />
              <button className="wz-chip" disabled={off || vecchia || !/^https?:\/\//.test(nRef.trim())} onClick={() => { salva({ ref_urls: [...(sc.ref_urls ?? []), nRef.trim()] }); setNRef(""); }}>Aggiungi</button>
            </span>
          )}
        </div>
      </div>

      {!ripresa && !vecchia && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="wz-kicker">Fotogrammi da scegliere</span>
          <div className="wz-azioni">
            {[2, 3, 4].filter((n) => n >= CANDIDATI_MIN && n <= CANDIDATI_MAX).map((n) => (
              <button key={n} className={`wz-chip${prevCand && nCand === n ? " on" : ""}`} disabled={off || inCorso} onClick={() => chiediCandidati(n)}>Fanne {n}</button>
            ))}
          </div>
          {prevCand && (
            <div className="wz-preventivo">
              <span>{nCand} fotogrammi: costano circa <b>{euro(prevCand.euro)}</b>{prevCand.euro_uno != null ? ` (${euro(prevCand.euro_uno)} l'uno)` : ""}. Non toccano il fotogramma che c'è.</span>
              <span style={{ flex: 1 }} />
              <button className="wz-btn chiaro piccolo" onClick={() => setPrevCand(null)}>Annulla</button>
              <button className="wz-btn blu piccolo" disabled={off || prevCand.euro == null} onClick={faiCandidati}>Fallo · {euro(prevCand.euro)}</button>
            </div>
          )}
          {inCorso && <span className="wz-nota" role="status">I fotogrammi stanno arrivando…</span>}
          {cand.length > 0 && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {cand.map((c) => {
                const tenuto = sc.start_image_url === c.url;
                return (
                  <figure key={c.id} style={{ margin: 0, width: 96, display: "flex", flexDirection: "column", gap: 4 }}>
                    <img src={c.url} alt="Fotogramma candidato" style={{ width: 96, aspectRatio: "9/16", objectFit: "cover", borderRadius: 10, outline: tenuto ? "2px solid #1D4ED8" : "none" }} />
                    <button className={`wz-chip${tenuto ? " on" : ""}`} disabled={off || tenuto} onClick={() => tieni(c.id)}>{tenuto ? "Tenuto" : "Tieni questo"}</button>
                  </figure>
                );
              })}
            </div>
          )}
          {cand.length > 0 && <span className="wz-nota">Per «tieni questo, rifai gli altri» premi di nuovo «Fanne»: i vecchi restano in Libreria.</span>}
        </div>
      )}

      {occupato && <span className="wz-nota" role="status">{occupato}</span>}
      {esito && <span className={esito.ok ? "wz-nota" : "wz-errore"} role={esito.ok ? "status" : "alert"}>{esito.testo}</span>}
    </div>
  );
}
