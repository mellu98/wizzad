"use client";

// La home del Clipping: da dove si entra, e cosa c'è dentro.
//
// Non è un elenco di funzioni: è l'ordine in cui si lavora. Prima si porta
// dentro una sorgente, poi il sistema trova i momenti, poi si monta. Le card
// grandi sono i due ingressi veri; sotto c'è il lavoro in corso, che è la
// ragione per cui uno torna su questa pagina.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Progetto = { id: number; name: string; durata_s: number | null; status: string; clip: number; approvate: number };
type Check = { label: string; ok: boolean; href: string; nota: string };

const mmss = (s: number | null) => {
  if (!s) return "—";
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export default function ClipHome({ progetti, checklist = [], clipTotali }: {
  progetti: Progetto[]; checklist?: Check[]; clipTotali: number;
}) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function carica(file: File) {
    if (busy) return;
    setBusy(true); setMsg(t("Carico la sorgente…"));
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "video/mp4" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const pub = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      })).json();
      if (!pub.ok) throw new Error(pub.error);
      const j = await (await fetch("/api/clip/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", nome: file.name.replace(/\.[^.]+$/, ""), url: pub.url, kind: "upload" }),
      })).json();
      if (!j.ok) throw new Error(j.error);
      router.push(`/clipping/${j.id}`);
    } catch (e) {
      setMsg(`${t("Non caricato:")} ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  }

  const inCorso = progetti.filter((p) => p.status !== "analizzato" || p.approvate === 0).slice(0, 4);

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">{t("da lungo a verticale")}</div>
        <h1 className="hm-titolo">Clipping</h1>
        <p className="hm-sub">
          {t("Carichi un video lungo, il sistema lo trascrive parola per parola e ti propone i momenti che reggono da soli. Tu approvi, monti, ed esce con i sottotitoli al fotogramma giusto.")}
        </p>
      </div>

      {checklist.length > 0 && (
        <div className="sb-check">
          {checklist.map((c) => (
            <Link key={c.label} href={c.href} className={`sb-chip ${c.ok ? "ok" : "ko"}`} title={c.nota}>
              {c.ok ? "✓" : "○"} {t(c.label)}
            </Link>
          ))}
        </div>
      )}

      {/* ── I due ingressi ── */}
      <div className="cl-ingressi">
        <label className={`cl-ing cl-ing-primo ${busy ? "occupato" : ""}`}>
          <span className="cl-ing-ic">⬆</span>
          <span className="cl-ing-t">
            <b>{busy ? t("Carico…") : t("Porta dentro un video")}</b>
            <em>{t("Intervista, podcast, live, webinar: da qui parte tutto")}</em>
          </span>
          <input type="file" accept="video/*,audio/*" hidden disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void carica(f); e.currentTarget.value = ""; }} />
        </label>
        <Link className="cl-ing" href="/clipping/sorgenti">
          <span className="cl-ing-ic">▤</span>
          <span className="cl-ing-t">
            <b>{t("Riprendi una sorgente")}</b>
            <em>{progetti.length} {t("sorgenti")} · {clipTotali} {t("clip")}</em>
          </span>
        </Link>
      </div>
      {msg && <p className="sb-msg">{msg}</p>}

      {/* ── Cosa c'è dentro: solo quello che esiste davvero ── */}
      <div className="cl-cards">
        <Link className="cl-card" href="/clipping/sorgenti">
          <div className="cl-card-fig cl-fig-auto">
            <span /><span /><span /><span />
          </div>
          <b>{t("AutoClip")}</b>
          <p>{t("Il modello legge il parlato cronometrato e propone i momenti che reggono staccati dal resto. Tu approvi.")}</p>
        </Link>
        <Link className="cl-card" href="/clipping/libreria">
          <div className="cl-card-fig cl-fig-editor">
            <span className="cl-fig-sub" />
          </div>
          <b>{t("Editor di montaggio")}</b>
          <p>{t("Stile dei sottotitoli, titolo, marchio e inquadratura, con l'anteprima che mostra esattamente quello che uscirà.")}</p>
        </Link>
        <Link className="cl-card" href="/clipping/account">
          <div className="cl-card-fig cl-fig-tracker">
            <span /><span /><span />
          </div>
          <b>{t("Account seguiti")}</b>
          <p>{t("Crescita, costanza e soprattutto gli outlier: quali post hanno fatto molte volte la mediana di quel profilo.")}</p>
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
