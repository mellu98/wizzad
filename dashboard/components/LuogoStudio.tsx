"use client";

// Il pannello dei LUOGHI ricorrenti: il «dove» come identità, al pari del «chi».
//
// Il ristorante 1 deve restare il ristorante 1 in ogni scena. Qui si crea il
// luogo, si descrive, si generano le PROVE nello stile dell'ad — quante
// servono, correggendo il tiro con le indicazioni — e si sceglie la migliore
// come riferimento bloccato. Da quel momento ogni scena col luogo riparte
// dalla stessa sala.
//
// ── Lo stesso controllo dell'avatar ───────────────────────────────────────
//
// Un avatar si apre, si rinomina, riceve foto caricate, si cancella. Un luogo
// no: le card della libreria non si aprivano, e un luogo esistente non si
// poteva più toccare. Ora si apre dalla card, si rinomina, una foto vera del
// posto si carica come riferimento (vale più di qualunque descrizione), si
// duplica per adattarlo, si elimina.
//
// ── Le inquadrature stanno sul luogo ──────────────────────────────────────
//
// La stanza è una; le camere sono punti precisi in quella stanza. Nel podcast
// la camera dell'ospite e quella del conduttore erano due immagini pagate ogni
// volta dentro l'ad, e con l'ad morivano. Qui si bloccano UNA volta, con la
// regola dei 180 gradi già scritta: la prossima ad girata lì riparte da
// quelle. Ogni inquadratura è vuota di persone — la persona la mette la scena.

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import { ANGOLI } from "@/lib/studio/luoghi-preset";
import { leggiJson } from "@/lib/leggi-json";

type Angolazione = { angolo: string; url: string; scelta_il: string };
type Luogo = {
  id: number; name: string; description: string | null; reference_urls: string[];
  avatar_id: number | null; angolazioni: Angolazione[] | null; preset: string | null;
};
type Prova = { id: number; url: string; created_at: string };
type Avatar = { id: number; name: string };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function LuogoStudio({
  stileId, formato, progettoId, avatars, luogoAttivo, stimaImmagine, onAssegna, onChiudi,
}: {
  stileId: string | null;
  formato: string;
  /** null dalla Libreria: i luoghi vivono nel brand, non in un progetto */
  progettoId: number | null;
  avatars: Avatar[];
  luogoAttivo: number | null;
  stimaImmagine: number;
  /** assente in Libreria: lì non c'è una scena a cui assegnarli */
  onAssegna?: (luogoId: number | null) => void;
  onChiudi: () => void;
}) {
  const t = useT();
  const [luoghi, setLuoghi] = useState<Luogo[]>([]);
  const [sel, setSel] = useState<number | null>(luogoAttivo);
  const [prove, setProve] = useState<Prova[]>([]);
  const [angoliProve, setAngoliProve] = useState<Record<string, Prova[]>>({});
  const [inGen, setInGen] = useState(0);
  const [inGenPer, setInGenPer] = useState<Record<string, number>>({});
  const [nuovoNome, setNuovoNome] = useState("");
  const [indicazioni, setIndicazioni] = useState("");
  const [indAngolo, setIndAngolo] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const luogo = luoghi.find((l) => l.id === sel) ?? null;
  const angoli = new Map((luogo?.angolazioni ?? []).map((a) => [a.angolo, a.url]));

  async function post(body: unknown) {
    const r = await fetch("/api/studio/luoghi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await leggiJson(r); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  const carica = useCallback(async (luogoId: number | null): Promise<number> => {
    const r = await fetch(`/api/studio/luoghi${luogoId ? `?luogo=${luogoId}` : ""}`);
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    if (!j.ok) return 0;
    setLuoghi((j.luoghi as Luogo[]) ?? []);
    if (luogoId) {
      setProve((j.prove as Prova[]) ?? []);
      setAngoliProve((j.angoli_prove as Record<string, Prova[]>) ?? {});
      setInGen(Number(j.in_generazione ?? 0));
      setInGenPer((j.in_generazione_per as Record<string, number>) ?? {});
    }
    return Number(j.in_generazione ?? 0);
  }, []);

  useEffect(() => { void carica(sel); }, [sel, carica]);
  function avviaPolling() {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const attivi = await carica(sel);
      if (attivi === 0 && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }, 6000);
  }
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  async function crea() {
    const nome = nuovoNome.trim();
    if (!nome || busy) return;
    setBusy("crea"); setMsg(null);
    const j = await post({ azione: "crea", nome });
    if (j.ok) { setNuovoNome(""); await carica(null); setSel(Number(j.id)); }
    else setMsg(String(j.error));
    setBusy(null);
  }

  async function salva(patch: Record<string, unknown>) {
    if (!luogo) return;
    setLuoghi((cur) => cur.map((l) => (l.id === luogo.id ? { ...l, ...patch as Partial<Luogo> } : l)));
    const j = await post({ azione: "salva", id: luogo.id, ...patch });
    if (!j.ok) setMsg(String(j.error));
  }

  async function generaProva() {
    if (!luogo || busy) return;
    setBusy("prova"); setMsg(null);
    const j = await post({
      azione: "genera_prova", id: luogo.id, stile: stileId ?? undefined, formato,
      indicazioni: indicazioni.trim() || undefined, progetto_id: progettoId,
    });
    if (j.ok) { setMsg(`${t("Prova avviata")} (${eur(Number(j.stima))}): ${t("compare qui da sola.")}`); setInGen((n) => n + 1); setInGenPer((m) => ({ ...m, prova: (m.prova ?? 0) + 1 })); avviaPolling(); }
    else setMsg(`${t("Non parte:")} ${j.error}`);
    setBusy(null);
  }

  async function generaAngolo(angolo: string) {
    if (!luogo || busy) return;
    setBusy(`ang-${angolo}`); setMsg(null);
    const j = await post({
      azione: "genera_angolazione", id: luogo.id, angolo, formato,
      indicazioni: (indAngolo[angolo] ?? "").trim() || undefined, progetto_id: progettoId,
    });
    if (j.ok) { setInGen((n) => n + 1); setInGenPer((m) => ({ ...m, [angolo]: (m[angolo] ?? 0) + 1 })); avviaPolling(); }
    else setMsg(`${t("Non parte:")} ${j.error}`);
    setBusy(null);
  }

  async function scegli(p: Prova) {
    if (!luogo) return;
    const j = await post({ azione: "scegli", id: luogo.id, url: p.url });
    if (j.ok) await carica(luogo.id); else setMsg(String(j.error));
  }
  async function rimuoviRef(url: string) {
    if (!luogo) return;
    const j = await post({ azione: "rimuovi_riferimento", id: luogo.id, url });
    if (j.ok) await carica(luogo.id); else setMsg(String(j.error));
  }
  async function scegliAngolo(angolo: string, url: string | null) {
    if (!luogo) return;
    const j = await post(url ? { azione: "angolazione_scegli", id: luogo.id, angolo, url } : { azione: "angolazione_rimuovi", id: luogo.id, angolo });
    if (j.ok) await carica(luogo.id); else setMsg(String(j.error));
  }

  // Una foto vera del posto vale più di qualunque descrizione: si riallega
  // identica invece di essere reinterpretata. Stessa strada dell'avatar.
  async function caricaFoto(file: File) {
    if (!luogo) return;
    setBusy("foto"); setMsg(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const pub = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }));
      if (!pub.ok) throw new Error(pub.error);
      const j = await post({ azione: "scegli", id: luogo.id, url: pub.url });
      if (!j.ok) throw new Error(j.error);
      await carica(luogo.id);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  }

  async function duplica() {
    if (!luogo || busy) return;
    const nome = window.prompt(t("Nome della copia da adattare"), `${luogo.name} 2`);
    if (!nome) return;
    setBusy("dup");
    const j = await post({ azione: "duplica", id: luogo.id, nome });
    if (j.ok) { await carica(null); setSel(Number(j.id)); setMsg(t("Copia creata: cambia la descrizione e genera le sue prove.")); }
    else setMsg(String(j.error));
    setBusy(null);
  }

  async function elimina() {
    if (!luogo || busy) return;
    if (!window.confirm(`${t("Eliminare")} «${luogo.name}»? ${t("Le scene che lo usano restano; le prove pagate restano in libreria.")}`)) return;
    setBusy("del");
    const j = await post({ azione: "elimina", id: luogo.id });
    if (j.ok) { setSel(null); await carica(null); } else setMsg(String(j.error));
    setBusy(null);
  }

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="an-dlg lg-dlg">
        <div className="an-head">
          <b>📍 {t("Luoghi ricorrenti")}</b>
          <span className="tk-muted">{t("il ristorante 1 resta il ristorante 1, in ogni scena")}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label={t("Chiudi")}>✕</button>
        </div>

        <div className="lg-lista">
          {luoghi.map((l) => (
            <button key={l.id} type="button" className={`lib-tipo ${sel === l.id ? "on" : ""}`} onClick={() => setSel(l.id)}>
              📍 {l.name}{l.reference_urls.length ? "" : " · ∅"}
            </button>
          ))}
          <span className="lg-nuovo">
            <input value={nuovoNome} onChange={(e) => setNuovoNome(e.target.value)}
              placeholder={t("es. Ristorante 1")} onKeyDown={(e) => { if (e.key === "Enter") void crea(); }} />
            <button className="tk-btn" type="button" disabled={busy === "crea" || !nuovoNome.trim()} onClick={() => void crea()}>
              {busy === "crea" ? "…" : `＋ ${t("Crea")}`}
            </button>
          </span>
        </div>

        {msg && <p className="sb-msg">{msg}</p>}

        {luogo && (
          <div className="lg-corpo">
            {/* Il nome si cambia qui, come per l'avatar. */}
            <div className="lg-testa">
              <input className="lg-nome" defaultValue={luogo.name} key={`n-${luogo.id}`}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== luogo.name) void salva({ nome: v }); }} />
              {luogo.preset && <span className="lg-preset">{t("da studio standard")} · {luogo.preset}</span>}
              <span className="lg-testa-az">
                <button className="tk-btn" type="button" disabled={!!busy} onClick={() => void duplica()} title={t("Una copia con la stessa descrizione, da cambiare: la base resta")}>
                  ⧉ {t("Duplica per adattarlo")}
                </button>
                <button className="pgd-link lg-del" type="button" disabled={!!busy} onClick={() => void elimina()}>{t("Elimina")}</button>
              </span>
            </div>

            <div className="an-scelte">
              <label className="sb-scelta" style={{ flex: 1, minWidth: 260 }}>
                <span className="sb-scelta-l">{t("Com'è questo luogo")}</span>
                <textarea className="lg-descr" defaultValue={luogo.description ?? ""} key={luogo.id}
                  placeholder={t("Sala, materiali, luce, cosa c'è intorno: è la base di ogni prova.")}
                  onBlur={(e) => void salva({ descrizione: e.target.value.trim() })} />
              </label>
              <label className="sb-scelta">
                <span className="sb-scelta-l">{t("Avatar di casa")}</span>
                <select className="sb-mani" value={luogo.avatar_id ?? ""}
                  title={t("Il personaggio di questo luogo: quando la scena ha il luogo ma non un volto, il volto lo porta lui")}
                  onChange={(e) => void salva({ avatar_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">— {t("nessuno")}</option>
                  {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            </div>

            {/* I riferimenti bloccati: l'identità del luogo. Una foto vera si
                carica; una prova generata si sceglie. */}
            <div className="lg-refs">
              <span className="sb-scelta-l">
                {t("Riferimenti bloccati — entrano in ogni scena col luogo")}
                <label className={`pgd-carica lg-carica ${busy ? "off" : ""}`}>
                  {busy === "foto" ? "…" : `＋ ${t("Carica una foto del posto")}`}
                  <input type="file" accept="image/*" hidden disabled={!!busy}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaFoto(f); e.target.value = ""; }} />
                </label>
              </span>
              {luogo.reference_urls.length > 0 ? (
                <div className="av-refs">
                  {luogo.reference_urls.map((u) => (
                    <span className="av-ref" key={u}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" loading="lazy" />
                      <button type="button" title={t("Togli dai riferimenti")} onClick={() => void rimuoviRef(u)}>✕</button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="tk-muted" style={{ fontSize: 12, margin: 0 }}>{t("Nessun riferimento: carica una foto o genera una prova e scegline una.")}</p>
              )}
            </div>

            {/* Le prove della tavola: quante servono, col tiro corretto. */}
            <div className="an-scelte" style={{ alignItems: "flex-end" }}>
              <label className="sb-scelta" style={{ flex: 1, minWidth: 240 }}>
                <span className="sb-scelta-l">{t("Indicazioni per la prossima prova")}</span>
                <input className="sb-mani" value={indicazioni} onChange={(e) => setIndicazioni(e.target.value)}
                  placeholder={t("es. più luce calda, tavoli in legno scuro, niente bancone")} />
              </label>
              <button className="sb-all" type="button" disabled={busy === "prova"} onClick={() => void generaProva()}>
                {busy === "prova" ? "…" : `✨ ${t("Genera una prova")} · ${eur(stimaImmagine)}`}
              </button>
            </div>

            {((inGenPer.prova ?? 0) > 0 || prove.length > 0) && (
              <div className="pres-amb">
                {Array.from({ length: inGenPer.prova ?? 0 }).map((_, i) => (
                  <div className="pres-amb-item pgd-prova-gen lg-gen" key={`g${i}`} aria-busy="true"><span className="pgd-prova-q" /></div>
                ))}
                {prove.map((p) => {
                  const scelta = luogo.reference_urls.includes(p.url);
                  return (
                    <button key={p.id} type="button" className={`pres-amb-item${scelta ? " sel" : ""}`}
                      onClick={() => { if (!scelta) void scegli(p); }}
                      title={scelta ? t("È già un riferimento") : t("Usa questa prova come riferimento del luogo")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="" loading="lazy" />
                      {scelta && <span className="pres-amb-sel">✓ {t("riferimento")}</span>}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── Le inquadrature: la stessa stanza da camere precise ───── */}
            <div className="lg-angoli">
              <span className="sb-scelta-l">
                {t("Le inquadrature del luogo — si bloccano una volta, valgono per ogni ad girata qui")}
              </span>
              {luogo.reference_urls.length === 0 && (
                <p className="tk-muted" style={{ fontSize: 12, margin: 0 }}>
                  {t("Prima blocca un riferimento: un'inquadratura è questa stanza vista da un'altra camera.")}
                </p>
              )}
              <div className="lg-angoli-g">
                {ANGOLI.map((a) => {
                  const bloccata = angoli.get(a.id) ?? null;
                  const tries = angoliProve[a.id] ?? [];
                  const gen = inGenPer[a.id] ?? 0;
                  return (
                    <div className={`lg-angolo ${bloccata ? "ok" : ""}`} key={a.id}>
                      <div className="lg-angolo-t"><b>{a.nome}</b><em>{a.serve}</em></div>
                      {bloccata ? (
                        <div className="lg-angolo-b">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={bloccata} alt="" />
                          <button type="button" className="pgd-link" onClick={() => void scegliAngolo(a.id, null)}>{t("sblocca")}</button>
                        </div>
                      ) : (
                        <div className="lg-angolo-v">{t("non ancora bloccata")}</div>
                      )}
                      <div className="lg-angolo-az">
                        <input className="sb-mani" value={indAngolo[a.id] ?? ""} placeholder={t("correzione, se serve")}
                          onChange={(e) => setIndAngolo((m) => ({ ...m, [a.id]: e.target.value }))} />
                        <button className="tk-btn" type="button" disabled={!!busy || luogo.reference_urls.length === 0}
                          onClick={() => void generaAngolo(a.id)}>
                          {busy === `ang-${a.id}` ? "…" : `✦ ${bloccata || tries.length ? t("Un'altra") : t("Genera")} · ${eur(stimaImmagine)}`}
                        </button>
                      </div>
                      {(gen > 0 || tries.length > 0) && (
                        <div className="pgd-prove">
                          {Array.from({ length: gen }).map((_, i) => (
                            <div className="pgd-prova pgd-prova-gen" key={`g${i}`} aria-busy="true"><span className="pgd-prova-q" /></div>
                          ))}
                          {tries.map((p) => (
                            <button key={p.id} type="button" className={`pgd-prova ${bloccata === p.url ? "on" : ""}`}
                              title={bloccata === p.url ? t("È l'inquadratura bloccata") : t("Blocca questa inquadratura")}
                              onClick={() => { if (bloccata !== p.url) void scegliAngolo(a.id, p.url); }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.url} alt="" />
                              {bloccata === p.url && <i className="pgd-prova-ok">✓</i>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {onAssegna ? (
              <div className="an-azioni">
                <button className="tk-btn" type="button" onClick={() => onAssegna(null)}>{t("Togli il luogo dalla scena")}</button>
                <button className="sb-all" type="button" disabled={luogo.reference_urls.length === 0}
                  title={luogo.reference_urls.length === 0 ? t("Prima scegli almeno una prova come riferimento") : ""}
                  onClick={() => onAssegna(luogo.id)}>
                  ✓ {t("Usa in questa scena")}
                </button>
              </div>
            ) : (
              <div className="an-azioni">
                <span className="tk-muted" style={{ fontSize: 12 }}>
                  {luogo.reference_urls.length === 0
                    ? t("Genera una prova e scegline una: quella diventa il riferimento bloccato del luogo.")
                    : t("Riferimento bloccato: da adesso ogni scena che sceglie questo luogo riparte da qui.")}
                </span>
              </div>
            )}
            {inGen > 0 && <p className="sb-note">{t("Generazione in corso: compare qui da sola.")}</p>}
          </div>
        )}

        <p className="mt-nota">
          {t("Le prove sono tavole VUOTE nello stile dell'ad: il luogo è il palco, i personaggi entrano nelle scene. Una volta scelto un riferimento, le prove successive ripartono dalla stessa sala.")}
        </p>
      </div>
    </div>
  );
}
