"use client";

/**
 * Le card dei modelli: contenuti organici e ads da cui ripartire.
 *
 * La differenza con i framework è cosa hai davanti quando scegli. Un framework
 * è una struttura — giusta, ma astratta. Un modello è un video che ha già
 * funzionato: lo guardi, capisci in tre secondi se è il tuo tono, e parti.
 *
 * «Sviluppa da questo» non copia il video: crea il progetto, applica la
 * struttura che quel modello usa, e attacca il riferimento al progetto perché
 * resti sotto gli occhi mentre si scrive. Il copy poi viene dalla tua Bibbia,
 * con le tue parole e il tuo prodotto — altrimenti è la pubblicità di un altro
 * con dentro il tuo logo.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

export type Modello = {
  id: number; tipo: "organico" | "ads"; nome: string;
  descrizione: string | null; video_url: string | null; cover_url: string | null;
  fonte: string | null; flow: string | null; durata_s: number | null; tag: string[];
};

type Props = {
  organici: Modello[];
  ads: Modello[];
  oltre: { organico: number; ads: number };
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
};

export default function ModelliGallery({ organici, ads, oltre, linguaBrand }: Props) {
  const router = useRouter();
  const t = useT();
  const [tab, setTab] = useState<"organico" | "ads">("organico");
  const [aperto, setAperto] = useState<Modello | null>(null);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  // In che lingua nasce il progetto: vuoto eredita quella del brand.
  const [lingua, setLingua] = useState("");
  const [copySubito, setCopySubito] = useState(true);
  const [fase, setFase] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const lista = tab === "organico" ? organici : ads;
  const fuori = tab === "organico" ? oltre.organico : oltre.ads;

  async function post(url: string, body: Record<string, unknown>) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await leggiJson(r); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  async function sviluppa(m: Modello) {
    if (busy) return;
    setBusy(true); setErrore(null);
    try {
      const nomeProgetto = nome.trim() || `${m.nome} · ${new Date().toLocaleDateString("it-IT")}`;
      setFase(t("Creo il progetto…"));
      const p = await post("/api/studio/progetto", { nome: nomeProgetto, scheletro: false, ...(lingua ? { lingua } : {}) });
      if (!p.ok) { setErrore(p.error ?? "Progetto non creato"); return; }

      // La struttura, se il modello ne dichiara una. Senza flow il progetto
      // nasce vuoto e il video resta comunque il riferimento: meglio un
      // progetto con un modello davanti che nessun progetto.
      if (m.flow) {
        setFase(t("Applico la struttura del modello…"));
        const a = await post("/api/studio/flow", { azione: "applica", progetto_id: p.id, flow: m.flow });
        if (!a.ok) { setErrore(`Progetto creato, struttura no: ${a.error}`); return; }
      }
      if (copySubito && m.flow) {
        setFase(t("L'AI scrive il copy dalla tua Bibbia… (mezzo minuto)"));
        const c = await post("/api/studio/flow", {
          azione: "scrivi", progetto_id: p.id, flow: m.flow,
          angolo: angolo.trim() || undefined,
        });
        // Il copy che non parte non si porta via il progetto: la struttura c'è,
        // il riferimento c'è, e si scrive dalla Lavagna.
        if (!c.ok) setErrore(`${t("Progetto e struttura ci sono, il copy no")}: ${c.error}`);
      }
      router.push(`/studio/${p.id}`);
    } catch {
      setErrore(t("Qualcosa non ha risposto"));
    } finally {
      setBusy(false); setFase(null);
    }
  }

  return (
    <>
      <div className="mdl-tabs">
        <button type="button" className={tab === "organico" ? "on" : ""} onClick={() => setTab("organico")}>
          {t("Contenuti organici")} <span>{organici.length}</span>
        </button>
        <button type="button" className={tab === "ads" ? "on" : ""} onClick={() => setTab("ads")}>
          {t("Ads")} <span>{ads.length}</span>
        </button>
      </div>

      <div className="mdl-griglia">
        {lista.map((m) => (
          <button key={m.id} type="button" className="mdl-card" onClick={() => { setAperto(m); setErrore(null); }}>
            <span className="mdl-video">
              {m.video_url ? (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <video src={m.video_url} poster={m.cover_url ?? undefined} muted loop playsInline
                  onMouseEnter={(e) => void (e.currentTarget as HTMLVideoElement).play().catch(() => {})}
                  onMouseLeave={(e) => { const v = e.currentTarget as HTMLVideoElement; v.pause(); v.currentTime = 0; }} />
              ) : <span className="mdl-novideo">—</span>}
              {m.durata_s ? <span className="mdl-durata">{m.durata_s}s</span> : null}
            </span>
            <span className="mdl-corpo">
              <span className="mdl-nome">{m.nome}</span>
              {m.descrizione && <span className="mdl-desc">{m.descrizione}</span>}
              <span className="mdl-meta">
                {m.fonte && <em>{m.fonte}</em>}
                {m.tag.slice(0, 3).map((x) => <i key={x}>{x}</i>)}
              </span>
            </span>
          </button>
        ))}
      </div>

      {fuori > 0 && (
        <p className="mdl-oltre">
          {t("Altri")} <b>{fuori}</b> {tab === "organico" ? t("modelli organici") : t("modelli di ads")} {t("con un piano superiore.")}
        </p>
      )}

      {aperto && (
        <div className="mdl-velo" onClick={() => !busy && setAperto(null)}>
          <div className="mdl-pop" onClick={(e) => e.stopPropagation()}>
            <div className="mdl-pop-testa">
              <b>{aperto.nome}</b>
              <button type="button" onClick={() => !busy && setAperto(null)} aria-label="Chiudi">✕</button>
            </div>
            {aperto.video_url && (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video className="mdl-pop-video" src={aperto.video_url} poster={aperto.cover_url ?? undefined} controls playsInline />
            )}
            {aperto.descrizione && <p className="mdl-pop-desc">{aperto.descrizione}</p>}
            {!aperto.flow && (
              <p className="mdl-pop-nota">
                {t("Questo modello non ha ancora una struttura collegata: il progetto nasce vuoto, col video come riferimento.")}
              </p>
            )}

            <label className="mdl-campo">
              <span>{t("Nome del progetto")}</span>
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={aperto.nome} disabled={busy} />
            </label>
            <label className="mdl-campo">
              <span>{t("Lingua")}</span>
              <select value={lingua} onChange={(e) => setLingua(e.target.value)} disabled={busy}>
                <option value="">{linguaBrand ? `${t("— del brand")}: ${nomeLingua(linguaBrand)}` : t("Lingua del brand")}</option>
                {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
              </select>
            </label>
            {aperto.flow && (
              <>
                <label className="mdl-campo">
                  <span>{t("Angolo")}</span>
                  <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
                    placeholder={t("vuoto = quello della Bibbia")} disabled={busy} />
                </label>
                <label className="mdl-check">
                  <input type="checkbox" checked={copySubito} onChange={(e) => setCopySubito(e.target.checked)} disabled={busy} />
                  <span>{t("Scrivi subito il copy con la mia Bibbia")}</span>
                </label>
              </>
            )}

            {errore && <div className="mdl-err">{errore}</div>}
            {fase && <div className="mdl-fase">{fase}</div>}

            <button type="button" className="mdl-vai" onClick={() => void sviluppa(aperto)} disabled={busy}>
              {busy ? t("Un attimo…") : t("Sviluppa da questo")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
