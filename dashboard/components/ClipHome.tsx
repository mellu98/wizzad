"use client";

// La home del Clipping.
//
// La forma è quella che funziona negli strumenti di clipping: tre ingressi in
// cima, il tuo stato subito sotto, poi le cose che il ramo sa fare in ordine
// di importanza. Una differenza sostanziale però c'è, ed è voluta.
//
// Dove gli altri mettono punti esperienza e serie di giorni consecutivi, qui
// ci sono i PASSI VERI, letti dai dati: hai una sorgente? è trascritta? hai
// approvato un momento? l'hai montato? Un contatore di XP misura quanto sei
// stato sull'app; questo misura quanto sei vicino ad avere una clip da
// pubblicare — che è l'unica cosa per cui l'app esiste. E siccome viene dai
// fatti, quando dice «fatto» è vero.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Progetto = { id: number; name: string; durata_s: number | null; status: string; clip: number; approvate: number };
type Check = { label: string; ok: boolean; href: string; nota: string };
type Passo = { id: string; label: string; nota: string; fatto: boolean; href: string };
type Settimana = { giorno: string; iniziale: string; clip: number; oggi: boolean };
type Avviso = { id: string; gravita: "ferma" | "attenzione" | "info"; titolo: string; testo: string; quando: string | null; href?: string };

const mmss = (s: number | null) => {
  if (!s) return "—";
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

// «2 h fa» invece di una data: in una lista di avvisi conta la distanza da
// adesso, non il giorno esatto.
function quandoBreve(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60_000));
  if (min < 1) return "ora";
  if (min < 60) return `${min} min fa`;
  const ore = Math.round(min / 60);
  if (ore < 24) return `${ore} h fa`;
  const g = Math.round(ore / 24);
  return g === 1 ? "ieri" : `${g} g fa`;
}

export default function ClipHome({
  progetti, checklist = [], clipTotali, passi, settimana, minutiTrascritti, avvisi = [],
}: {
  progetti: Progetto[]; checklist?: Check[]; clipTotali: number;
  passi: Passo[]; settimana: Settimana[]; minutiTrascritti: number;
  /** cosa è successo alle tue sorgenti: prende il posto dei passi quando sono finiti */
  avvisi?: Avviso[];
}) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function carica(file: File) {
    if (busy) return;
    setBusy(true); setMsg(t("Carico la sorgente…"));
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "video/mp4" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const pub = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }));
      if (!pub.ok) throw new Error(pub.error);
      const j = await leggiJson(await fetch("/api/clip/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", nome: file.name.replace(/\.[^.]+$/, ""), url: pub.url, kind: "upload" }),
      }));
      if (!j.ok) throw new Error(j.error);
      router.push(`/clipping/${j.id}`);
    } catch (e) {
      setMsg(`${t("Non caricato:")} ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  }

  const fatti = passi.filter((p) => p.fatto).length;
  const mancano = passi.length - fatti;
  const daFermare = avvisi.filter((a) => a.gravita === "ferma").length;
  const clipSettimana = settimana.reduce((n, g) => n + g.clip, 0);
  const inCorso = progetti.filter((p) => p.status !== "analizzato" || p.approvate === 0).slice(0, 4);

  return (
    <div className="page clh">
      {/* ── I tre ingressi ─────────────────────────────────────────────── */}
      <div className="clh-ingressi">
        <label className={`clh-ing clh-ing-scuro ${busy ? "occupato" : ""}`}>
          <span className="clh-ing-ic">⬆</span>
          <span className="clh-ing-t">
            <b>{busy ? t("Carico…") : t("Nuova sorgente")}</b>
            <em>{t("Un video lungo: da qui parte tutto")}</em>
          </span>
          <span className="clh-ing-f">›</span>
          <input type="file" accept="video/*,audio/*" hidden disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void carica(f); e.currentTarget.value = ""; }} />
        </label>
        <Link className="clh-ing clh-ing-acceso" href="/clipping/libreria">
          <span className="clh-ing-ic">✎</span>
          <span className="clh-ing-t">
            <b>{t("Editor di montaggio")}</b>
            <em>{t("Sottotitoli, titolo, marchio")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </Link>
        <Link className="clh-ing clh-ing-chiaro" href="/clipping/strumenti">
          <span className="clh-ing-ic">✦</span>
          <span className="clh-ing-t">
            <b>{t("Gli strumenti")}</b>
            <em>{t("AutoClip, trascrizione, pacchetto di montaggio e altro")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </Link>
      </div>

      {msg && <p className="sb-msg">{msg}</p>}

      {/* ── Dove sei, e cosa hai fatto ─────────────────────────────────── */}
      <div className="clh-stato">
        {/* Finiti i primi passi il pannello cambia mestiere: cinque spunte
            verdi non sono informazione. Al loro posto gli avvisi veri, in una
            lista che scorre dentro la stessa altezza. */}
        <div className="clh-pannello">
          {mancano > 0 ? (
            <>
              <div className="clh-p-head">
                <div>
                  <span className="clh-p-eti">{t("i primi passi")}</span>
                  <b>{`${mancano} ${mancano === 1 ? t("passo") : t("passi")} ${t("al primo montaggio")}`}</b>
                </div>
                <span className="clh-p-conta">{fatti}<em> / {passi.length}</em></span>
              </div>
              <div className="clh-barra"><span style={{ width: `${(fatti / Math.max(1, passi.length)) * 100}%` }} /></div>
              <div className="clh-passi">
                {passi.map((p) => (
                  <Link key={p.id} className={`clh-passo ${p.fatto ? "fatto" : ""}`} href={p.href}>
                    <span className="clh-passo-v">{p.fatto ? "✓" : "○"}</span>
                    <span className="clh-passo-t">
                      <b>{t(p.label)}</b>
                      <em>{t(p.nota)}</em>
                    </span>
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="clh-p-head">
                <div>
                  <span className="clh-p-eti">{t("avvisi")}</span>
                  <b>{avvisi.length === 0
                    ? t("niente da segnalare")
                    : `${avvisi.length} ${avvisi.length === 1 ? t("cosa da sapere") : t("cose da sapere")}`}</b>
                </div>
                {daFermare > 0 && <span className="clh-p-conta clh-p-conta-ko">{daFermare}<em> {t("bloccanti")}</em></span>}
              </div>
              <div className="clh-avvisi">
                {avvisi.length === 0 ? (
                  <p className="clh-avvisi-vuoto">
                    {t("Nessun avviso: niente è fermo, niente aspetta te. Qui compare solo ciò che è successo davvero.")}
                  </p>
                ) : avvisi.map((a) => {
                  const riga = (
                    <>
                      <span className={`clh-av-ic ${a.gravita}`}>{a.gravita === "ferma" ? "✕" : a.gravita === "attenzione" ? "!" : "✓"}</span>
                      <span className="clh-av-t"><b>{a.titolo}</b><em>{a.testo}</em></span>
                      {a.quando && <span className="clh-av-q">{quandoBreve(a.quando)}</span>}
                    </>
                  );
                  return a.href
                    ? <Link key={a.id} className={`clh-av ${a.gravita}`} href={a.href}>{riga}</Link>
                    : <div key={a.id} className={`clh-av ${a.gravita}`}>{riga}</div>;
                })}
              </div>
            </>
          )}
          {checklist.some((c) => !c.ok) && (
            <div className="clh-manca">
              {checklist.filter((c) => !c.ok).map((c) => (
                <Link key={c.label} href={c.href} className="sb-chip ko" title={c.nota}>○ {t(c.label)}</Link>
              ))}
            </div>
          )}
        </div>

        <div className="clh-pannello clh-pannello-lat">
          <div className="clh-p-head">
            <div>
              <span className="clh-p-eti">{t("questa settimana")}</span>
              <b>{clipSettimana} {clipSettimana === 1 ? t("clip approvata") : t("clip approvate")}</b>
            </div>
          </div>
          <div className="clh-sett">
            {settimana.map((g) => (
              <span key={g.giorno} className={`clh-g ${g.clip > 0 ? "pieno" : ""} ${g.oggi ? "oggi" : ""}`} title={`${g.giorno}: ${g.clip}`}>
                <b>{g.clip > 0 ? g.clip : ""}</b>
                <em>{g.iniziale}</em>
              </span>
            ))}
          </div>
          <div className="clh-nota-lat">
            <b>{minutiTrascritti} {t("minuti trascritti")}</b>
            <p>
              {t("La trascrizione si paga una volta per sorgente: è il costo vero del ramo, e questo è quanto ne hai usato in tutto.")}
            </p>
          </div>
        </div>
      </div>

      {/* ── Le due cose grandi ─────────────────────────────────────────── */}
      <div className="clh-due">
        <Link className="clh-grande" href="/clipping/sorgenti">
          <div className="clh-fig clh-fig-auto">
            <span className="clh-lungo" />
            <span className="clh-frecce">→</span>
            <span className="clh-verticali"><i /><i /><i /></span>
          </div>
          <div className="clh-grande-t">
            <b>AutoClip</b>
            <p>{t("Trasforma un video lungo nei momenti che reggono da soli, automaticamente")}</p>
          </div>
          <span className="clh-prova">{t("Provalo")} ›</span>
        </Link>

        <Link className="clh-grande" href="/clipping/libreria">
          <div className="clh-fig clh-fig-mont">
            <span className="clh-quadro">
              <i className="clh-q-tit" />
              <i className="clh-q-sub" />
            </span>
            <span className="clh-stili"><i /><i /><i /><i /></span>
          </div>
          <div className="clh-grande-t">
            <b>{t("Editor di montaggio")}</b>
            <p>{t("Stile dei sottotitoli, titolo e marchio, con l'anteprima che non mente")}</p>
          </div>
          <span className="clh-prova">{t("Provalo")} ›</span>
        </Link>
      </div>

      {/* ── Le tre medie ───────────────────────────────────────────────── */}
      <div className="clh-tre">
        <Link className="clh-media" href="/clipping/sorgenti">
          <div className="clh-fig-m clh-m-sorg"><i /><i /><i /></div>
          <b>{t("Sorgenti")}</b>
          <p>{progetti.length} {t("video lunghi")} · {clipTotali} {t("momenti")}</p>
        </Link>
        <Link className="clh-media" href="/clipping/libreria">
          <div className="clh-fig-m clh-m-lib"><i /><i /><i /><i /></div>
          <b>{t("Libreria clip")}</b>
          <p>{t("Tutte le clip, divise per stato: cosa è pronto e cosa aspetta")}</p>
        </Link>
        <Link className="clh-media" href="/clipping/account">
          <div className="clh-fig-m clh-m-track"><i /><i /><i /></div>
          <b>{t("Account seguiti")}</b>
          <p>{t("Crescita, costanza e outlier: cosa funziona per gli altri")}</p>
        </Link>
      </div>

      {inCorso.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>{t("Da finire")}</h3>
            <Link className="day-link" href="/clipping/sorgenti">{t("tutte le sorgenti")} →</Link>
          </div>
          <div className="cl-corso">
            {inCorso.map((p) => (
              <Link key={p.id} className="cl-corso-r" href={`/clipping/${p.id}`}>
                <b>{p.name}</b>
                <span className="tk-muted">{mmss(p.durata_s)}</span>
                <span className={p.status === "nuovo" ? "sb-chip ko" : "sb-chip"}>
                  {p.status === "nuovo" ? t("da trascrivere") : p.status === "trascritto" ? t("da analizzare") : `${p.clip} ${t("momenti")}`}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
