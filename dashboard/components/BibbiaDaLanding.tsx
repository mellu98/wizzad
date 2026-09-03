"use client";

// La Bibbia dalle fonti vere del brand.
//
// Tre cose che prima mancavano:
//   - si vede COSA sta succedendo. La compilazione è uno stream di eventi:
//     ogni pagina che viene letta e ogni sezione che viene scritta si
//     annunciano mentre accade, con lo shade acceso su quella in lavorazione.
//     Un'attesa muta di due minuti sembra un blocco, non un lavoro;
//   - le fonti sono più di una e SANNO cosa sono: la landing vende, il sito
//     racconta chi sei. Chiedere l'identità a una pagina di vendita produce
//     identità da pagina di vendita;
//   - i competitor non sono tre: sono quanti ne segui, ognuno con una nota che
//     dice all'AI cosa guardare su quel sito.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Tipo = "landing" | "sito" | "competitor";
type Fonte = { tipo: Tipo; url: string; nota: string };
type StatoSez = "attesa" | "lavoro" | "scritta" | "proposta" | "vuota" | "errore";
type Sez = { path: string; titolo: string; stato: StatoSez; nota?: string };
type Riga = { url: string; stato: StatoSez; nota?: string; caratteri?: number };

const ETICHETTA: Record<Tipo, { nome: string; ph: string; aiuto: string }> = {
  landing: { nome: "Landing / pagina che vende", ph: "https://il-tuo-sito.com/prodotto", aiuto: "offerta, benefici, obiezioni, struttura" },
  sito: { nome: "Sito", ph: "https://il-tuo-sito.com", aiuto: "chi sei, tono di voce, posizionamento" },
  competitor: { nome: "Competitor", ph: "https://competitor.com", aiuto: "cosa vende, promessa, prezzo, leve" },
};

export default function BibbiaDaLanding() {
  const router = useRouter();
  const t = useT();
  const [fonti, setFonti] = useState<Fonte[]>([{ tipo: "landing", url: "", nota: "" }]);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [sezioni, setSezioni] = useState<Sez[]>([]);
  const [righe, setRighe] = useState<Riga[]>([]);
  const [fatto, setFatto] = useState<{ scritte: number; proposte: number; vuote: number; nota?: string; restano?: number } | null>(null);
  const [deep, setDeep] = useState(false);
  const [buchi, setBuchi] = useState(false);
  const [buchiInfo, setBuchiInfo] = useState<{ totali: number; trovati: number } | null>(null);
  const annulla = useRef<AbortController | null>(null);

  const cambia = (i: number, patch: Partial<Fonte>) =>
    setFonti((f) => f.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const aggiungi = (tipo: Tipo) => setFonti((f) => [...f, { tipo, url: "", nota: "" }]);
  const togli = (i: number) => setFonti((f) => f.filter((_, k) => k !== i));

  const pronte = fonti.filter((f) => /^https?:\/\/\S+/i.test(f.url.trim()));

  async function avvia(azione: "fonti" | "avatar_deep" | "buchi") {
    if (busy) return;
    if (azione === "fonti" && pronte.length === 0) return;
    setBusy(true); setErrore(null); setSezioni([]); setRighe([]); setFatto(null); setDeep(azione !== "fonti"); setBuchi(azione === "buchi");
    const ac = new AbortController();
    annulla.current = ac;
    try {
      const r = await fetch("/api/bibbia/compila", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ac.signal,
        body: JSON.stringify({ azione, fonti: pronte.map((f) => ({ tipo: f.tipo, url: f.url.trim(), nota: f.nota.trim() || undefined })) }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({ error: `errore ${r.status}` }));
        setErrore(j.error ?? "Compilazione non riuscita");
        return;
      }
      // Lo stream, riga per riga: ogni `data: {...}` è un fatto già successo.
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let resto = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        resto += dec.decode(value, { stream: true });
        const parti = resto.split("\n\n");
        resto = parti.pop() ?? "";
        for (const p of parti) {
          const riga = p.split("\n").find((x) => x.startsWith("data: "));
          if (!riga) continue;
          let e: Record<string, unknown>;
          try { e = JSON.parse(riga.slice(6)); } catch { continue; }
          applica(e);
        }
      }
      router.refresh();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setErrore((e as Error).message);
    } finally { setBusy(false); annulla.current = null; }
  }

  function applica(e: Record<string, unknown>) {
    const fase = String(e.fase ?? "");
    if (fase === "piano") {
      if (e.buchi_totali != null) setBuchiInfo({ totali: Number(e.buchi_totali) || 0, trovati: Number(e.buchi_trovati) || 0 });
      setSezioni(((e.sezioni as { path: string; titolo: string }[]) ?? []).map((s) => ({ ...s, stato: "attesa" as StatoSez })));
      setRighe(((e.competitor as string[]) ?? []).map((url) => ({ url, stato: "attesa" as StatoSez })));
    } else if (fase === "leggo") {
      const url = String(e.url);
      setRighe((r) => (r.some((x) => x.url === url) ? r.map((x) => (x.url === url ? { ...x, stato: "lavoro" } : x)) : [...r, { url, stato: "lavoro" }]));
    } else if (fase === "letta") {
      const url = String(e.url);
      setRighe((r) => r.map((x) => (x.url === url
        ? { ...x, stato: e.ok ? "attesa" : "errore", nota: e.ok ? undefined : String(e.error ?? ""), caratteri: Number(e.caratteri) || undefined }
        : x)));
    } else if (fase === "scrivo") {
      const path = String(e.path);
      setSezioni((s) => s.map((x) => (x.path === path ? { ...x, stato: "lavoro" } : x)));
    } else if (fase === "sezione") {
      const path = String(e.path);
      setSezioni((s) => s.map((x) => (x.path === path ? { ...x, stato: String(e.esito) as StatoSez, nota: e.nota ? String(e.nota) : undefined } : x)));
    } else if (fase === "competitor") {
      const url = String(e.url);
      setRighe((r) => r.map((x) => (x.url === url ? { ...x, stato: String(e.esito) as StatoSez, nota: e.nota ? String(e.nota) : undefined } : x)));
    } else if (fase === "errore") {
      setErrore(String(e.error ?? "errore"));
    } else if (fase === "fine") {
      setFatto({ scritte: Number(e.scritte) || 0, proposte: Number(e.proposte) || 0, vuote: Number(e.vuote) || 0, nota: e.nota ? String(e.nota) : undefined, restano: e.restano != null ? Number(e.restano) : undefined });
    }
  }

  const icona = (s: StatoSez) =>
    s === "scritta" ? "✓" : s === "proposta" ? "◪" : s === "errore" ? "✕" : s === "vuota" ? "–" : "";

  return (
    <div className="bl panel">
      <div className="panel-head">
        <h3>{t("Compila dalle tue fonti")}</h3>
        <span className="tk-muted">{t("le pagine che hai già scritto sanno tutto: si leggono e si scompongono")}</span>
      </div>
      <p className="tk-muted bl-nota">
        {t("La landing dice cosa vendi e come; il sito dice chi sei; ogni competitor dice dove sei forte e dove lasci un varco. Si scrive solo ciò che le pagine sostengono: le sezioni senza materiale restano vuote, e ciò che c'era già non si perde — backup e aggiunta in coda, con data e fonte.")}
      </p>

      <div className="bl-fonti">
        {fonti.map((f, i) => (
          <div key={i} className={`bl-fonte t-${f.tipo}`}>
            <select value={f.tipo} onChange={(ev) => cambia(i, { tipo: ev.target.value as Tipo })} disabled={busy}>
              {(Object.keys(ETICHETTA) as Tipo[]).map((k) => <option key={k} value={k}>{t(ETICHETTA[k].nome)}</option>)}
            </select>
            <input value={f.url} onChange={(ev) => cambia(i, { url: ev.target.value })}
              placeholder={ETICHETTA[f.tipo].ph} disabled={busy}
              onKeyDown={(ev) => { if (ev.key === "Enter") void avvia("fonti"); }} />
            <input className="bl-nota-in" value={f.nota} onChange={(ev) => cambia(i, { nota: ev.target.value })}
              placeholder={f.tipo === "competitor" ? t("cosa guardare (es. come giustificano il prezzo)") : t("nota per l'AI (facoltativa)")}
              disabled={busy} />
            {fonti.length > 1 && (
              <button type="button" className="bl-x" onClick={() => togli(i)} disabled={busy} aria-label={t("Togli")}>✕</button>
            )}
          </div>
        ))}
      </div>

      <div className="bl-piu">
        <button type="button" onClick={() => aggiungi("landing")} disabled={busy}>＋ {t("Landing")}</button>
        <button type="button" onClick={() => aggiungi("sito")} disabled={busy}>＋ {t("Sito")}</button>
        <button type="button" onClick={() => aggiungi("competitor")} disabled={busy}>＋ {t("Competitor")}</button>
        <span className="tk-muted">{t("quanti ne vuoi: ogni competitor è una lettura in più, costa millesimi")}</span>
      </div>

      <div className="bl-riga">
        <button className="sb-all" type="button" disabled={busy || pronte.length === 0} onClick={() => void avvia("fonti")}>
          {busy && !deep ? t("Sto leggendo…") : `✨ ${t("Compila la Bibbia")}`}
        </button>
        <button className="tk-btn" type="button" disabled={busy} onClick={() => void avvia("avatar_deep")}
          title={t("Cerca sul web come parla davvero chi compra: recensioni, forum, commenti")}>
          {busy && deep && !buchi ? t("Sto cercando…") : `◔ ${t("Ricerca profonda sull'avatar")}`}
        </button>
        <button className="tk-btn" type="button" disabled={busy} onClick={() => void avvia("buchi")}
          title={t("Conta le sezioni vuote o troppo corte, poi cerca il materiale per riempirle: Bibbia, pagine indicate, web")}>
          {busy && buchi ? t("Riempio i buchi…") : `🔎 ${t("Trova cosa manca e riempila")}`}
        </button>
        {busy && (
          <button className="tk-btn" type="button" onClick={() => annulla.current?.abort()}>{t("Ferma")}</button>
        )}
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      {(righe.length > 0 || sezioni.length > 0) && (
        <div className="bl-lavoro">
          {righe.length > 0 && (
            <div className="bl-col">
              <b className="bl-col-t">{t("Pagine")}</b>
              {righe.map((r) => (
                <div key={r.url} className={`bl-voce s-${r.stato}`}>
                  <span className="bl-ic">{r.stato === "lavoro" ? <i className="bl-shade" aria-hidden>◈</i> : icona(r.stato)}</span>
                  <span className="bl-nome">{r.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 46)}</span>
                  {r.caratteri ? <em>{(r.caratteri / 1000).toFixed(1)}k</em> : null}
                  {r.nota && <em className="bl-err">{r.nota.slice(0, 60)}</em>}
                </div>
              ))}
            </div>
          )}
          {sezioni.length > 0 && (
            <div className="bl-col">
              <b className="bl-col-t">{buchi ? t("Sezioni mancanti") : deep ? t("Ricerca sull'avatar") : t("Sezioni della Bibbia")}{buchi && buchiInfo ? ` · ${buchiInfo.trovati} ${t("su")} ${buchiInfo.totali}` : ""}</b>
              {sezioni.map((s) => (
                <div key={s.path} className={`bl-voce s-${s.stato}`}>
                  <span className="bl-ic">{s.stato === "lavoro" ? <i className="bl-shade" aria-hidden>◈</i> : icona(s.stato)}</span>
                  <span className="bl-nome">{t(s.titolo)}</span>
                  <em>{s.stato === "lavoro" ? t("scrivo…") : s.stato === "vuota" ? t("senza materiale") : s.stato === "proposta" ? t("proposta (sezione bloccata)") : s.path.split("/")[0]}</em>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {fatto && (
        <div className="bl-esito">
          <p><b>✓ {fatto.scritte} {t("sezioni scritte")}</b>{fatto.proposte ? ` · ◪ ${fatto.proposte} ${t("proposte")}` : ""}{fatto.vuote ? ` · – ${fatto.vuote} ${t("senza materiale")}` : ""}{fatto.restano ? ` · ${fatto.restano} ${t("ancora da riempire: rilancia")}` : ""}</p>
          {fatto.nota && <p className="tk-muted">{fatto.nota}</p>}
          <p className="tk-muted bl-fine">{t("Rileggi le sezioni: le pagine sanno vendere, ma la Bibbia la correggi tu.")}</p>
        </div>
      )}
    </div>
  );
}
