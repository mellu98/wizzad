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

type Rif = { id: number; url: string; op: string | null; source: string };
type Avatar = { id: number; name: string; refs: number };
type Stile = { id: string; nome: string; icon: string };
type Modello = { id: number; label: string; model_id: string; stima: number };
type Lotto = { id: number; nome: string; stato: string; lingue: string[]; varianti: number; stima: number | null; creato: string };
type Riga = {
  id: number; lotto: number; lingua: string; variante: number; stato: string;
  errore: string | null; url: string | null; ref: string;
  copy: { blocchi?: { ruolo: string; testo: string }[] } | null;
};

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);
const bandiera = (id: string) => LINGUE.find((l) => l.id === id)?.bandiera ?? "•";
const nomeL = (id: string) => LINGUE.find((l) => l.id === id)?.nome ?? id;

export default function StaticheBlocco({
  riferimenti, avatars, stili, modelli, lotti, righe, linguaCasa, residuo,
}: {
  riferimenti: Rif[]; avatars: Avatar[]; stili: Stile[]; modelli: Modello[];
  lotti: Lotto[]; righe: Riga[]; linguaCasa: string; residuo: number;
}) {
  const router = useRouter();
  const t = useT();
  const [scelti, setScelti] = useState<number[]>([]);
  const [lingue, setLingue] = useState<string[]>([linguaCasa]);
  const [varianti, setVarianti] = useState(1);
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
  const fermo = useRef(false);

  const unitario = modelli.find((m) => m.model_id === modello)?.stima ?? 0;
  const quante = scelti.length * Math.max(lingue.length, 1) * varianti;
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
        body: JSON.stringify({ azione: "avanza", id, prodotto }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Il lotto si è fermato"); break; }
      router.refresh();
      if (j.finito) break;
      await new Promise((res) => setTimeout(res, 6000));
    }
    setInCorso(null);
  }

  useEffect(() => () => { fermo.current = true; }, []);

  async function lancia() {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/studio/statiche", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "crea",
          nome: nome.trim() || `Statiche ${new Date().toLocaleDateString("it-IT")}`,
          riferimenti: scelti.map((id) => ({ asset_id: id, url: riferimenti.find((x) => x.id === id)?.url })),
          lingue, varianti, stile, modello, formato,
          avatar_id: avatar || null, angolo, brief,
        }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Lotto non creato"); return; }
      setScelti([]); setNome("");
      setAperto(j.id);
      router.refresh();
      avanza(j.id);
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="stb">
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
        {riferimenti.length === 0 ? (
          <p className="tk-muted">
            {t("La libreria è vuota. Carica i frame di un'ad dal tab Riferimento di un progetto, oppure genera qualcosa: tutto ciò che entra come immagine può fare da partenza.")}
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
          <label className="stb-largo"><span>{t("Angolo — cosa deve far leva")}</span>
            <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
              placeholder="dorme di là, ma tu non dormi" />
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
          <em>{scelti.length} riferimenti × {Math.max(lingue.length, 1)} lingue × {varianti}</em>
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
                <div className="stb-esiti">
                  {mie.map((r) => (
                    <div className={`stb-esito ${r.stato}`} key={r.id}>
                      {r.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a href={r.url} target="_blank" rel="noreferrer"><img src={r.url} alt="" loading="lazy" /></a>
                      ) : (
                        <div className="stb-vuota">
                          {r.stato === "errore" ? "✕" : r.stato === "in_corso" ? "…" : "·"}
                        </div>
                      )}
                      <div className="stb-esito-p">
                        <b>{bandiera(r.lingua)} {nomeL(r.lingua)}{L.varianti > 1 ? ` · v${r.variante}` : ""}</b>
                        {r.errore
                          ? <em className="tk-bad">{r.errore}</em>
                          : <em>{r.copy?.blocchi?.[0]?.testo ?? "—"}</em>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
