"use client";

// La home del Clipping: si carica una sorgente lunga e si entra a tagliarla.
//
// L'upload passa dallo stesso storage dello Studio: un video lungo è un file
// come un altro, e avere due strade per caricare significherebbe due strade
// da tenere allineate.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Progetto = { id: number; name: string; source_kind: string; durata_s: number | null; status: string; created_at: string };
type Check = { label: string; ok: boolean; href: string; nota: string };

const STATO: Record<string, string> = { nuovo: "da trascrivere", trascritto: "trascritto", analizzato: "momenti pronti" };
const mmss = (s: number | null) => {
  if (!s) return "—";
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export default function ClipHome({ progetti, checklist = [] }: { progetti: Progetto[]; checklist?: Check[] }) {
  const router = useRouter();
  const t = useT();
  const [nome, setNome] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function carica(file: File) {
    if (busy) return;
    setBusy("upload"); setMsg(null);
    try {
      const firma = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      })).json();
      if (!firma.ok) throw new Error(firma.error);
      setMsg(t("Carico la sorgente…"));
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "video/mp4" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const pub = await (await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      })).json();
      if (!pub.ok) throw new Error(pub.error);

      const j = await (await fetch("/api/clip/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", nome: nome.trim() || file.name.replace(/\.[^.]+$/, ""), url: pub.url, kind: "upload" }),
      })).json();
      if (!j.ok) throw new Error(j.error);
      router.push(`/clipping/${j.id}`);
    } catch (e) {
      setMsg(`${t("Non caricato:")} ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(null); }
  }

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">{t("da lungo a verticale")}</div>
        <h1 className="hm-titolo">Clipping</h1>
        <p className="hm-sub">
          {t("Carichi un video lungo, il sistema lo trascrive parola per parola e ti propone i momenti che reggono da soli. Tu approvi, e il montaggio esce già coi sottotitoli al fotogramma giusto.")}
        </p>
      </div>

      {/* Cosa serve per lavorare qui: verificato, non promesso. Le chiavi
          sono per brand, e una pagina muta su ciò che manca sembra rotta. */}
      {checklist.length > 0 && (
        <div className="sb-check">
          {checklist.map((c) => (
            <Link key={c.label} href={c.href} className={`sb-chip ${c.ok ? "ok" : "ko"}`} title={c.nota}>
              {c.ok ? "✓" : "○"} {t(c.label)}
            </Link>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="panel-head">
          <h3>{t("Nuova sorgente")}</h3>
          <span className="tk-muted">{t("un video lungo: intervista, podcast, live, webinar")}</span>
        </div>
        <div className="cl-nuovo">
          <input value={nome} onChange={(e) => setNome(e.target.value)}
            placeholder={t("Nome (vuoto = quello del file)")} />
          <label className="sb-all">
            {busy === "upload" ? "…" : `⬆ ${t("Carica il video")}`}
            <input type="file" accept="video/*,audio/*" hidden disabled={!!busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void carica(f); e.currentTarget.value = ""; }} />
          </label>
        </div>
        {msg && <p className="sb-msg">{msg}</p>}
        <p className="sim-note">
          {t("La trascrizione costa una volta sola per sorgente: da lì escono sia i tagli sia i sottotitoli, che sono le stesse parole cronometrate.")}
        </p>
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>{t("Le tue sorgenti")}</h3>
          <Link className="day-link" href="/clipping/account">{t("Account seguiti")} →</Link>
        </div>
        {progetti.length === 0 ? (
          <p className="tk-muted">{t("Ancora niente: carica il primo video qui sopra.")}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("Sorgente")}</th><th>{t("Durata")}</th><th>{t("Stato")}</th><th></th>
                </tr>
              </thead>
              <tbody>
                {progetti.map((p) => (
                  <tr key={p.id}>
                    <td><Link className="day-link" href={`/clipping/${p.id}`}><b>{p.name}</b></Link></td>
                    <td className="tk-muted">{mmss(p.durata_s)}</td>
                    <td className={p.status === "analizzato" ? "tk-good" : "tk-muted"}>{t(STATO[p.status] ?? p.status)}</td>
                    <td><Link className="day-link" href={`/clipping/${p.id}`}>{t("apri")} →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
