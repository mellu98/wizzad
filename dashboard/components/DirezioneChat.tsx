"use client";

// La chat della Direzione: si dice cosa cambiare, e l'ad cambia.
//
// Le altre schermate chiedono una cosa per volta. Su un'ad da trenta scene una
// decisione sola («mettici Anna dappertutto tranne dove si vede il prodotto»)
// diventa trenta gesti — ed è il punto in cui si smette di farla. Qui la
// decisione si scrive, e quello che è successo si legge: ogni risposta porta
// le modifiche fatte, una per una, con il loro esito.
//
// Quello che NON fa è altrettanto importante: non genera e non spende. Le
// immagini e le clip restano i bottoni col prezzo scritto sopra.

import { useRef, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Azione = { tool: string; input: Record<string, unknown>; esito: string; ok: boolean };
type Msg = { role: "user" | "assistant"; testo: string; azioni?: Azione[]; errore?: boolean };

const ETICHETTE: Record<string, string> = {
  assegna_volto: "volto sulle scene",
  crea_avatar: "personaggio nuovo",
  imposta_luogo: "luogo delle scene",
  imposta_ambiente: "ambiente delle scene",
  imposta_serie: "impostazioni della serie",
  aggiungi_inserto: "inserto b-roll",
  scrivi_regia: "regia riscritta",
  riscrivi_battuta: "battuta riscritta",
  imposta_mani: "mani dichiarate",
};

export default function DirezioneChat({ progettoId, onAggiorna }: {
  progettoId: number; onAggiorna?: () => void;
}) {
  const t = useT();
  const [messaggi, setMessaggi] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [aperta, setAperta] = useState(false);
  const fondo = useRef<HTMLDivElement>(null);

  const SUGGERIMENTI = [
    t("Metti Anna su tutte le scene parlate e togli il volto dagli inserti"),
    t("Dove servirebbe un inserto? Aggiungili solo lì"),
    t("Le scene senza regia: scrivila tu guardando cosa dicono"),
    t("Cosa manca perché quest'ad sia coerente?"),
  ];

  async function manda(v?: string) {
    const msg = (v ?? testo).trim();
    if (!msg || busy) return;
    const storia = [...messaggi, { role: "user" as const, testo: msg }];
    setMessaggi(storia); setTesto(""); setBusy(true);
    try {
      const r = await leggiJson(await fetch("/api/studio/direzione-chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId, messaggi: storia.map((m) => ({ role: m.role, content: m.testo })) }),
      }));
      setMessaggi((c) => [...c, r.ok
        ? { role: "assistant", testo: r.risposta, azioni: r.azioni }
        : { role: "assistant", testo: r.error ?? "Errore", azioni: r.azioni, errore: true }]);
      // La pagina si rilegge solo se qualcosa è cambiato davvero: modifiche
      // che stanno nel database e non sulla schermata sembrano non fatte.
      if (r.ok && r.cambiato) onAggiorna?.();
    } catch (e) {
      setMessaggi((c) => [...c, { role: "assistant", testo: e instanceof Error ? e.message : String(e), errore: true }]);
    } finally {
      setBusy(false);
      setTimeout(() => fondo.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }

  return (
    <div className={`dch ${aperta ? "on" : ""}`}>
      <button className="dch-testa" type="button" onClick={() => setAperta((x) => !x)}>
        <b>💬 {t("Parla a quest'ad")}</b>
        <span className="tk-muted">
          {t("Chiedi una modifica e viene fatta: volti, luoghi, inserti, regie. Non genera e non spende.")}
        </span>
        <em>{aperta ? "▾" : "▸"}</em>
      </button>

      {aperta && (
        <div className="dch-corpo">
          {messaggi.length === 0 && (
            <div className="dch-sugg">
              {SUGGERIMENTI.map((s) => (
                <button key={s} type="button" className="btn ghost" onClick={() => void manda(s)}>{s}</button>
              ))}
            </div>
          )}

          <div className="dch-msgs">
            {messaggi.map((m, i) => (
              <div key={i} className={`dch-msg ${m.role} ${m.errore ? "err" : ""}`}>
                <div className="dch-testo">{m.testo}</div>
                {m.azioni && m.azioni.length > 0 && (
                  <details className="dch-azioni" open={m.azioni.some((a) => !a.ok)}>
                    <summary>
                      {m.azioni.filter((a) => a.ok).length}/{m.azioni.length} {t("modifiche fatte")}
                    </summary>
                    {m.azioni.map((a, k) => (
                      <div key={k} className={`dch-azione ${a.ok ? "ok" : "ko"}`}>
                        <b>{ETICHETTE[a.tool] ?? a.tool}</b>
                        <span>{a.esito}</span>
                      </div>
                    ))}
                  </details>
                )}
              </div>
            ))}
            {busy && <div className="dch-msg assistant attesa">{t("Sto cambiando…")}</div>}
            <div ref={fondo} />
          </div>

          <form className="dch-form" onSubmit={(e) => { e.preventDefault(); void manda(); }}>
            <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)}
              placeholder={t("Es. «crea un avatar Marco, 45 anni, e mettilo sulle scene 1-6»")}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void manda(); } }} />
            <button className="btn primary" type="submit" disabled={busy || !testo.trim()}>{t("Manda")}</button>
          </form>
        </div>
      )}
    </div>
  );
}
