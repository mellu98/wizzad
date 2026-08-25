"use client";

// Il popup dei LUOGHI ricorrenti: il «dove» come identità, al pari del «chi».
//
// Il ristorante 1 deve restare il ristorante 1 in ogni scena. Qui si crea il
// luogo, si descrive, si generano le PROVE nello stile dell'ad — quante
// servono, correggendo il tiro con le indicazioni — e si sceglie la migliore
// come riferimento bloccato. Da quel momento ogni scena col luogo riparte
// dalla stessa sala. Ogni luogo può avere il suo avatar «di casa»: quando la
// scena ha il luogo ma non un volto, il volto lo porta lui.

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/LinguaProvider";

type Luogo = { id: number; name: string; description: string | null; reference_urls: string[]; avatar_id: number | null };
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
  const [inGen, setInGen] = useState(0);
  const [nuovoNome, setNuovoNome] = useState("");
  const [indicazioni, setIndicazioni] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const luogo = luoghi.find((l) => l.id === sel) ?? null;

  async function post(body: unknown) {
    const r = await fetch("/api/studio/luoghi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await r.json(); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  const carica = useCallback(async (luogoId: number | null): Promise<number> => {
    const r = await fetch(`/api/studio/luoghi${luogoId ? `?luogo=${luogoId}` : ""}`);
    const j = await r.json().catch(() => ({ ok: false }));
    if (!j.ok) return 0;
    setLuoghi((j.luoghi as Luogo[]) ?? []);
    if (luogoId) { setProve((j.prove as Prova[]) ?? []); setInGen(Number(j.in_generazione ?? 0)); }
    return Number(j.in_generazione ?? 0);
  }, []);

  useEffect(() => { void carica(sel); }, [sel, carica]);
  // Il polling: finché una prova è in corsa, la griglia si aggiorna da sola.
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
    if (j.ok) { setMsg(`${t("Prova avviata")} (${eur(Number(j.stima))}): ${t("compare qui da sola.")}`); setInGen((n) => n + 1); avviaPolling(); }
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

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="an-dlg lg-dlg">
        <div className="an-head">
          <b>📍 {t("Luoghi ricorrenti")}</b>
          <span className="tk-muted">{t("il ristorante 1 resta il ristorante 1, in ogni scena")}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label={t("Chiudi")}>✕</button>
        </div>

        {/* La directory: si sceglie o si crea. */}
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

            {/* I riferimenti bloccati: l'identità del luogo. */}
            {luogo.reference_urls.length > 0 && (
              <div className="lg-refs">
                <span className="sb-scelta-l">{t("Riferimenti bloccati — entrano in ogni scena col luogo")}</span>
                <div className="av-refs">
                  {luogo.reference_urls.map((u) => (
                    <span className="av-ref" key={u}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" loading="lazy" />
                      <button type="button" title={t("Togli dai riferimenti")} onClick={() => void rimuoviRef(u)}>✕</button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Le prove: quante servono, col tiro corretto dalle indicazioni. */}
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
            {inGen > 0 && <p className="sb-note">{t("Prova in generazione: compare qui da sola.")}</p>}

            {prove.length > 0 && (
              <div className="pres-amb">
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

            {/* Dalla Libreria non c'è una scena a cui assegnare: il luogo si
                crea e si blocca, e lo si sceglierà da dentro le ads. */}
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
          </div>
        )}

        <p className="mt-nota">
          {t("Le prove sono tavole VUOTE nello stile dell'ad: il luogo è il palco, i personaggi entrano nelle scene. Una volta scelto un riferimento, le prove successive ripartono dalla stessa sala.")}
        </p>
      </div>
    </div>
  );
}
