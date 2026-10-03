"use client";

// La chat dell'assistenza: risposte che si POSSONO PREMERE.
//
// Una risposta che dice «vai su Studio → Avatar» lascia il lavoro a chi legge;
// la stessa risposta con sotto il bottone «Crea l'avatar» lo fa fare. Tre cose
// rendono questa chat utile invece che gentile:
//
//   - il testo è formattato (grassetto, elenchi) invece di mostrare gli
//     asterischi grezzi del modello;
//   - ogni risposta porta i suoi BOTTONI: «vai» apre la pagina giusta, «chiedi»
//     manda la domanda successiva al posto tuo — le scelte si premono, non si
//     riscrivono;
//   - si possono allegare SCHERMATE. Su un problema («non parte la
//     generazione») una foto vale dieci righe di descrizione, e l'assistenza
//     la chiede quando le serve invece di tirare a indovinare.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TestoRicco from "@/components/TestoRicco";
import { leggiJson } from "@/lib/leggi-json";

type Azione = { tipo: "vai"; label: string; href: string } | { tipo: "chiedi"; label: string; testo: string };
type Msg = {
  id?: number; role: "user" | "assistant"; content: string;
  meta?: { azioni?: Azione[]; chiedi_foto?: string | null; immagini?: string[] } | null;
};

const RAPIDE = [
  "Come creo la mia prima ad?",
  "Perché la generazione non parte?",
  "Quanto costa generare un'ad?",
  "Come uso la mia faccia come avatar?",
];

export default function AssistenzaChat({ iniziali }: { iniziali: Msg[] }) {
  const [messaggi, setMessaggi] = useState<Msg[]>(iniziali);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [allegati, setAllegati] = useState<string[]>([]);
  const [caricando, setCaricando] = useState(false);
  const fondoRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { fondoRef.current?.scrollIntoView({ block: "end" }); }, [messaggi.length, busy]);

  // Le schermate passano dallo stesso storage dello Studio: un file è un file.
  async function carica(files: FileList | null) {
    if (!files?.length || caricando) return;
    setCaricando(true); setErr(null);
    try {
      for (const f of Array.from(files).slice(0, 4 - allegati.length)) {
        if (!f.type.startsWith("image/")) continue;
        const firma = await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "firma", nome: f.name }),
        }).then(leggiJson);
        if (!firma.ok) { setErr(firma.error ?? "caricamento non riuscito"); continue; }
        const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": f.type }, body: f });
        if (!su.ok) { setErr("caricamento non riuscito"); continue; }
        const pub = await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
        }).then(leggiJson);
        if (pub.ok) setAllegati((a) => [...a, pub.url]);
      }
    } catch (e) { setErr((e as Error).message); }
    finally { setCaricando(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function invia(contenuto?: string) {
    const msg = (contenuto ?? testo).trim();
    if ((!msg && allegati.length === 0) || busy) return;
    const foto = allegati;
    setTesto(""); setAllegati([]); setErr(null); setBusy(true);
    setMessaggi((m) => [...m, { role: "user", content: msg, meta: foto.length ? { immagini: foto } : null }]);
    try {
      const r = await fetch("/api/assistenza", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testo: msg, immagini: foto }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErr(j.error ?? "errore"); return; }
      setMessaggi((m) => [...m, { role: "assistant", content: j.risposta, meta: { azioni: j.azioni ?? [], chiedi_foto: j.chiedi_foto ?? null } }]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function umano() {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/assistenza", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "umano" }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErr(j.error ?? "errore"); return; }
      setMessaggi((m) => [...m, { role: "assistant", content: j.risposta }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="asx"
      onDragOver={(e) => { e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); void carica(e.dataTransfer.files); }}>
      <div className="asx-filo">
        {messaggi.length === 0 && (
          <div className="asx-benvenuto">
            <b>Ciao! Sono l&apos;assistenza di wizzadd.ai.</b>
            <p>Rispondo su come si usa lo Studio, i costi, gli avatar, le integrazioni — e ti porto direttamente dove si fa la cosa. Se non so una cosa te lo dico, e c&apos;è sempre il bottone per parlare con una persona.</p>
            <div className="asx-rapide">
              {RAPIDE.map((q) => (
                <button key={q} type="button" onClick={() => void invia(q)} disabled={busy}>{q}</button>
              ))}
            </div>
          </div>
        )}

        {messaggi.map((m, i) => (
          <div key={m.id ?? `n${i}`} className={`asx-msg ${m.role}`}>
            {m.role === "assistant" && <span className="asx-chi" aria-hidden>◈</span>}
            <div className="asx-bolla">
              {m.role === "assistant" ? <TestoRicco testo={m.content} /> : <p>{m.content}</p>}

              {!!m.meta?.immagini?.length && (
                <div className="asx-foto">
                  {m.meta.immagini.map((u) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img key={u} src={u} alt="" />
                  ))}
                </div>
              )}

              {m.meta?.chiedi_foto && (
                <button type="button" className="asx-chiedi-foto" onClick={() => fileRef.current?.click()}>
                  📎 {m.meta.chiedi_foto} — <u>allega la schermata</u>
                </button>
              )}

              {!!m.meta?.azioni?.length && (
                <div className="asx-azioni">
                  {m.meta.azioni.map((a, k) => a.tipo === "vai" ? (
                    <Link key={k} href={a.href} className="asx-az vai">{a.label} →</Link>
                  ) : (
                    <button key={k} type="button" className="asx-az chiedi" disabled={busy}
                      onClick={() => void invia(a.testo)}>{a.label}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {busy && (
          <div className="asx-msg assistant">
            <span className="asx-chi" aria-hidden>◈</span>
            <div className="asx-bolla asx-scrive"><i /><i /><i /></div>
          </div>
        )}
        {err && <p className="tk-bad" style={{ fontSize: 12.5 }}>{err}</p>}
        <div ref={fondoRef} />
      </div>

      {allegati.length > 0 && (
        <div className="asx-pronti">
          {allegati.map((u) => (
            <span key={u} className="asx-pronto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" />
              <button type="button" onClick={() => setAllegati((a) => a.filter((x) => x !== u))} aria-label="Togli">✕</button>
            </span>
          ))}
          <em>{allegati.length}/4 — le manderò con la prossima domanda</em>
        </div>
      )}

      <div className="asx-barra">
        <input
          type="file" accept="image/*" multiple ref={fileRef} hidden
          onChange={(e) => void carica(e.target.files)}
        />
        <button className="asx-clip" type="button" onClick={() => fileRef.current?.click()}
          disabled={busy || caricando || allegati.length >= 4}
          title="Allega una schermata: su un problema vale dieci righe di descrizione">
          {caricando ? "…" : "📎"}
        </button>
        <input
          value={testo} onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void invia(); } }}
          placeholder="Scrivi la tua domanda… (o trascina qui una schermata)" disabled={busy}
        />
        <button className="sb-all" type="button" onClick={() => void invia()} disabled={busy || (!testo.trim() && allegati.length === 0)}>
          {busy ? "…" : "Invia"}
        </button>
        <button className="tk-btn" type="button" onClick={() => void umano()} disabled={busy}
          title="La conversazione passa a una persona: ti rispondiamo all'email dell'account">
          👤 Chiedi a un umano
        </button>
      </div>
    </div>
  );
}
