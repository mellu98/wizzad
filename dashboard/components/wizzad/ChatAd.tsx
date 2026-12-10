"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Ad } from "@/lib/wizzad/dati";
import { euro } from "@/lib/wizzad/conto";
import type { Modifica, PianoChat } from "@/lib/wizzad/scene-avanzate";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

type Msg = { ruolo: "tu" | "io"; testo: string };

/**
 * «Parla a quest'ad» (D7): si scrive cosa cambiare e la chat dice PRIMA quali
 * scene cambiano e quanto costa rifare le clip che diventano vecchie. Applica
 * solo testo (0 €) e solo dopo la conferma; le clip si rifanno dopo, una per una.
 */
export default function ChatAd({ ad, scenaId, bloccato }: { ad: Ad; scenaId: number; bloccato: boolean }) {
  const router = useRouter();
  const [storia, setStoria] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [occupato, setOccupato] = useState<string | null>(null);
  const [proposta, setProposta] = useState<{ piano: PianoChat; riassunto: string; modifiche: Modifica[] } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const vecchia = !ad.wizzad;

  async function invia() {
    const t = testo.trim();
    if (!t) return;
    setErrore(null); setProposta(null); setOccupato("Leggo la richiesta…");
    const r = await post("/api/wizzad/chat-scena", { azione: "proponi", ad_id: ad.id, messaggio: t, scena_id: scenaId, storia });
    setOccupato(null);
    if (!r.ok) { setErrore(r.error ?? "La chat non ha risposto."); return; }
    setStoria([...storia, { ruolo: "tu", testo: t }, { ruolo: "io", testo: r.risposta || r.riassunto }]);
    setTesto("");
    if (r.piano?.scene) setProposta({ piano: r.piano, riassunto: r.riassunto, modifiche: r.modifiche });
  }

  async function applica() {
    if (!proposta) return;
    setOccupato("Applico il testo…"); setErrore(null);
    const r = await post("/api/wizzad/chat-scena", { azione: "applica", ad_id: ad.id, modifiche: proposta.modifiche });
    setOccupato(null);
    if (!r.ok && !r.esiti) { setErrore(r.error ?? "Non si è applicato."); return; }
    const falliti = (r.esiti ?? []).filter((e: { ok: boolean }) => !e.ok);
    setStoria((s) => [...s, { ruolo: "io", testo: falliti.length ? `Applicato, ma ${falliti.length} scene no: ${falliti.map((e: { n: number; errore?: string }) => `scena ${e.n} (${e.errore})`).join("; ")}.` : `Fatto. ${r.nota}` }]);
    setProposta(null);
    router.refresh();
  }

  return (
    <div className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span className="wz-kicker">Parla a quest&apos;ad</span>
      {vecchia && <span className="wz-nota">Ad fatta prima di wizzad: qui si guarda e si scarica, non si cambia.</span>}
      {storia.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflow: "auto" }}>
          {storia.map((m, i) => (
            <span key={i} style={{ fontSize: 13.5, alignSelf: m.ruolo === "tu" ? "flex-end" : "flex-start", background: m.ruolo === "tu" ? "#EEF3FF" : "#F5F6F8", borderRadius: 10, padding: "6px 10px", maxWidth: "92%" }}>{m.testo}</span>
          ))}
        </div>
      )}
      {proposta && (
        <div className="wz-preventivo" style={{ flexDirection: "column", alignItems: "flex-start" }}>
          <span>{proposta.riassunto}</span>
          {proposta.piano.scartate.length > 0 && <span className="wz-nota">Lasciate fuori: {proposta.piano.scartate.map((s) => s.perche).join(" ")}</span>}
          <span style={{ display: "flex", gap: 8 }}>
            <button className="wz-btn chiaro piccolo" onClick={() => setProposta(null)}>Lascia stare</button>
            <button className="wz-btn blu piccolo" disabled={!!occupato || bloccato} onClick={applica}>Applica il testo · 0 €</button>
          </span>
        </div>
      )}
      <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} disabled={vecchia} placeholder="Es. nella scena 2 fai il tono più calmo e accorcia la battuta" aria-label="Cosa vuoi cambiare" />
      <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button className="wz-btn piccolo" disabled={!!occupato || bloccato || vecchia || !testo.trim()} onClick={invia}>Chiedi · 0 €</button>
        <span className="wz-nota">Prima ti dice cosa cambia e quanto costa; non spende niente.</span>
      </span>
      {occupato && <span className="wz-nota" role="status">{occupato}</span>}
      {errore && <span className="wz-errore" role="alert">{errore}</span>}
    </div>
  );
}
