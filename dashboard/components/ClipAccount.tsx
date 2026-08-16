"use client";

// Gli account seguiti: la parte che serve a capire cosa copiare.
//
// Sul come arrivano i numeri il sistema è esplicito, e la scelta è voluta:
// Instagram e TikTok non espongono i numeri di un profilo altrui, e i servizi
// che li «scrapano» violano i termini. Riempire questi grafici di numeri
// inventati sarebbe peggio che non averli — quindi le fotografie si prendono
// a mano o si importano da CSV, e ogni riga dice da dove viene.
//
// Il valore non è il numero di follower, che si legge aprendo il profilo: è
// l'OUTLIER — quale post ha fatto molte volte la mediana di quell'account.
// Quello è il pezzo copiabile.

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";

type Account = { id: number; piattaforma: string; handle: string; nome: string | null; ogni_ore: number; attivo: boolean };
type Snapshot = { rilevato_il: string; follower: number | null; post_totali: number | null; fonte: string };
type Post = { post_ref: string; url: string | null; titolo: string | null; pubblicato_il: string | null; views: number | null; likes: number | null; commenti: number | null };
type Dettaglio = {
  account: Account; snapshots: Snapshot[]; posts: Post[];
  crescita: { follower: number | null; giorni: number; alGiorno: number | null };
  costanza: { post: number; giorni: number; aSettimana: number | null; pausaMax: number | null };
  outlier: { mediana: number; fuori: (Post & { volte: number })[] };
};

const ICONA: Record<string, string> = { instagram: "◈", youtube: "▶", tiktok: "♪" };
const num = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("it-IT").format(n));
const giorno = (v: string | null) => (v ? new Date(v).toLocaleDateString("it-IT", { day: "2-digit", month: "short" }) : "—");

export default function ClipAccount({ account: iniziali }: { account: Account[] }) {
  const t = useT();
  const [account, setAccount] = useState<Account[]>(iniziali);
  const [sel, setSel] = useState<number | null>(iniziali[0]?.id ?? null);
  const [det, setDet] = useState<Dettaglio | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [csv, setCsv] = useState("");
  const [apriCsv, setApriCsv] = useState(false);

  async function post(body: unknown) {
    const r = await fetch("/api/clip/account", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await r.json(); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  const carica = useCallback(async (id: number | null) => {
    if (!id) { setDet(null); return; }
    const r = await fetch(`/api/clip/account?id=${id}`);
    const j = await r.json();
    if (j.ok) setDet(j as Dettaglio); else setMsg(j.error);
  }, []);
  useEffect(() => { void carica(sel); }, [sel, carica]);

  async function ricaricaLista() {
    const r = await fetch("/api/clip/account");
    const j = await r.json();
    if (j.ok) setAccount(j.account as Account[]);
  }

  async function crea(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy("crea"); setMsg(null);
    const j = await post({ azione: "crea", piattaforma: f.piattaforma, handle: f.handle, nome: f.nome, ogni_ore: Number(f.ogni_ore) });
    if (j.ok) { e.currentTarget.reset(); await ricaricaLista(); setSel(Number(j.id)); }
    else setMsg(j.error);
    setBusy(null);
  }

  async function rileva(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sel) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy("rileva");
    const j = await post({ azione: "rileva", id: sel, follower: f.follower, post_totali: f.post_totali, like_totali: f.like_totali });
    setMsg(j.ok ? t("Fotografia salvata: la crescita si legge da qui in avanti.") : j.error);
    if (j.ok) { e.currentTarget.reset(); await carica(sel); }
    setBusy(null);
  }

  async function aggiungiPost(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sel) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy("post");
    const j = await post({ azione: "post", id: sel, post: { url: f.url, titolo: f.titolo, data: f.data, views: f.views, likes: f.likes, commenti: f.commenti } });
    if (j.ok) { e.currentTarget.reset(); await carica(sel); } else setMsg(j.error);
    setBusy(null);
  }

  async function importa() {
    if (!sel || !csv.trim()) return;
    setBusy("csv");
    const j = await post({ azione: "importa_post", id: sel, csv });
    setMsg(j.ok ? `${j.n} ${t("post importati.")}` : j.error);
    if (j.ok) { setCsv(""); setApriCsv(false); await carica(sel); }
    setBusy(null);
  }

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">{t("cosa funziona per gli altri")}</div>
        <h1 className="hm-titolo">{t("Account seguiti")}</h1>
        <p className="hm-sub">
          {t("Il profilo dice quanti follower ha. Qui si legge il resto: quanto cresce, quanto spesso pubblica, e quali post hanno fatto molte volte la sua mediana — quelli sono i pezzi da studiare.")}
        </p>
      </div>

      {msg && <div className="sb-msg">{msg}</div>}

      <div className="panel">
        <div className="panel-head"><h3>{t("Segui un profilo")}</h3></div>
        <form onSubmit={crea} className="cl-acc-form">
          <select name="piattaforma" defaultValue="instagram">
            <option value="instagram">◈ Instagram</option>
            <option value="youtube">▶ YouTube</option>
            <option value="tiktok">♪ TikTok</option>
          </select>
          <input name="handle" required placeholder={t("handle senza @")} />
          <input name="nome" placeholder={t("nome (facoltativo)")} />
          <select name="ogni_ore" defaultValue="24">
            <option value="6">{t("ogni 6 ore")}</option>
            <option value="12">{t("ogni 12 ore")}</option>
            <option value="24">{t("una volta al giorno")}</option>
          </select>
          <button className="sb-all" disabled={busy === "crea"}>{busy === "crea" ? "…" : `＋ ${t("Segui")}`}</button>
        </form>
        <p className="sim-note">
          {t("La cadenza è il promemoria di quando tornare a fotografare: la rilevazione automatica non c'è, e non è una mancanza temporanea — i numeri di un profilo altrui non hanno un'API pubblica, e inventarli sarebbe peggio che non averli.")}
        </p>
      </div>

      {account.length > 0 && (
        <div className="lib-tipi" style={{ margin: "16px 0" }}>
          {account.map((a) => (
            <button key={a.id} type="button" className={`lib-tipo ${sel === a.id ? "on" : ""}`} onClick={() => setSel(a.id)}>
              {ICONA[a.piattaforma] ?? "◈"} {a.nome ?? a.handle}
            </button>
          ))}
        </div>
      )}

      {det && (
        <>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">{t("Follower")}</span></div>
              <div className="value">{num(det.snapshots[det.snapshots.length - 1]?.follower)}</div>
              <div className="detail">
                {det.crescita.giorni > 0
                  ? `${num(det.crescita.follower)} ${t("in")} ${det.crescita.giorni} ${t("giorni")}${det.crescita.alGiorno != null ? ` · ${num(det.crescita.alGiorno)}/${t("giorno")}` : ""}`
                  : t("serve più di una fotografia")}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
              <div className="head"><span className="label">{t("Costanza")}</span></div>
              <div className="value">{det.costanza.aSettimana ?? "—"}</div>
              <div className="detail">
                {det.costanza.aSettimana != null
                  ? `${t("post a settimana")} · ${t("pausa più lunga")} ${det.costanza.pausaMax}g`
                  : t("servono almeno due post con data")}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
              <div className="head"><span className="label">{t("Mediana views")}</span></div>
              <div className="value">{num(det.outlier.mediana)}</div>
              <div className="detail">{det.posts.length} {t("post noti")}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: det.outlier.fuori.length ? "var(--good)" : "var(--series-4)" }}>
              <div className="head"><span className="label">{t("Outlier virali")}</span></div>
              <div className="value">{det.outlier.fuori.length}</div>
              <div className="detail">{t("post sopra 2,5× la sua mediana")}</div>
            </div>
          </div>

          <div className="cl-acc-due">
            <div>
              {det.outlier.fuori.length > 0 && (
                <div className="panel" style={{ marginTop: 18 }}>
                  <div className="panel-head">
                    <h3>{t("Cosa ha funzionato")}</h3>
                    <span className="tk-muted">{t("i post molto sopra il suo normale")}</span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>{t("Post")}</th><th style={{ textAlign: "right" }}>{t("Views")}</th><th style={{ textAlign: "right" }}>× {t("mediana")}</th><th>{t("Data")}</th></tr></thead>
                      <tbody>
                        {det.outlier.fuori.slice(0, 12).map((p) => (
                          <tr key={p.post_ref}>
                            <td>{p.url ? <a className="day-link" href={p.url} target="_blank" rel="noreferrer">{(p.titolo ?? p.url).slice(0, 60)}</a> : (p.titolo ?? p.post_ref).slice(0, 60)}</td>
                            <td style={{ textAlign: "right" }}>{num(p.views)}</td>
                            <td style={{ textAlign: "right" }} className="tk-good">{p.volte}×</td>
                            <td className="tk-muted">{giorno(p.pubblicato_il)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-head">
                  <h3>{t("Il dossier")}</h3>
                  <span className="tk-muted">{t("da incollare in Claude")}</span>
                </div>
                <div className="cl-dossier">
                  <a className="tk-btn" href={`/api/clip/account?id=${det.account.id}&dossier=md`}>⬇ Markdown</a>
                  <a className="tk-btn" href={`/api/clip/account?id=${det.account.id}&dossier=csv`}>⬇ CSV</a>
                  <span className="tk-muted">
                    {t("Il Markdown è il formato giusto per un modello: crescita, costanza e outlier in un testo solo, da incollare e chiedere «cosa sta funzionando qui».")}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-head"><h3>{t("Nuova fotografia")}</h3></div>
                <form onSubmit={rileva} className="cl-mini-form">
                  <label><span>{t("Follower")}</span><input name="follower" type="number" min={0} /></label>
                  <label><span>{t("Post totali")}</span><input name="post_totali" type="number" min={0} /></label>
                  <label><span>{t("Like totali")}</span><input name="like_totali" type="number" min={0} /></label>
                  <button className="lp2-cta" disabled={busy === "rileva"}>{busy === "rileva" ? "…" : t("Salva")}</button>
                </form>
                <p className="sim-note">
                  {det.snapshots.length} {t("fotografie · la crescita esiste solo perché le vecchie restano.")}
                </p>
              </div>

              <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-head">
                  <h3>{t("Un post")}</h3>
                  <button className="day-link" type="button" style={{ background: "none", border: 0, cursor: "pointer" }}
                    onClick={() => setApriCsv((a) => !a)}>
                    {apriCsv ? t("chiudi") : t("importa CSV")}
                  </button>
                </div>
                {apriCsv ? (
                  <div className="an-campo">
                    <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={6}
                      placeholder={"data,views,like,commenti,titolo,url\n2026-08-01,120000,4300,210,Hook sul prezzo,https://…"} />
                    <button className="lp2-cta" style={{ marginTop: 8 }} disabled={busy === "csv" || !csv.trim()} onClick={() => void importa()}>
                      {busy === "csv" ? "…" : t("Importa")}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={aggiungiPost} className="cl-mini-form">
                    <label><span>URL</span><input name="url" required placeholder="https://…" /></label>
                    <label><span>{t("Titolo")}</span><input name="titolo" /></label>
                    <label><span>{t("Data")}</span><input name="data" type="date" /></label>
                    <label><span>Views</span><input name="views" type="number" min={0} /></label>
                    <label><span>Like</span><input name="likes" type="number" min={0} /></label>
                    <button className="lp2-cta" disabled={busy === "post"}>{busy === "post" ? "…" : t("Aggiungi")}</button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
