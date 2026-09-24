"use client";

// La galleria dei framework: si sfoglia, si apre, si parte.
//
// Ogni card porta tre cose che un template non ha: da quale campagna reale
// viene (col risultato), QUANDO conviene usarlo, e la sequenza completa delle
// sezioni con l'obiettivo di ognuna. «Parti da questo» non copia un testo:
// crea il progetto e applica il flow — le sezioni nascono vuote ma ognuna sa
// già che compito ha, e l'AI le sviluppa dalla Lavagna.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { LINGUE, nomeLingua } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

type Framework = {
  id: string; nome: string; fonte: string; quando: string; durata: number;
  sezioni: { label: string; obiettivo: string; durata: number; battute?: number }[];
};

export default function FrameworkGallery({ framework, linguaBrand, angoloIniziale }: {
  framework: Framework[];
  /** l'angolo scelto in home: riempie il campo, e si vede in testa alla pagina */
  angoloIniziale?: string;
  /** la lingua di casa del brand: dice cosa eredita l'opzione vuota */
  linguaBrand?: string;
}) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState(angoloIniziale ?? "");
  // In che lingua nasce il progetto: vuoto eredita quella del brand, come
  // ovunque nello Studio. Senza questo campo ogni ad partita da qui usciva
  // sempre nella lingua di casa, anche quando non era quella giusta.
  const [lingua, setLingua] = useState("");
  // Il copy subito, di default: è il metodo — struttura dal framework, lingua
  // dalla Bibbia — e il motivo per cui questa pagina esiste. Chi vuole
  // scrivere a mano lo spegne.
  const [copySubito, setCopySubito] = useState(true);
  const [fase, setFase] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  async function post(url: string, body: Record<string, unknown>) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await leggiJson(r); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // Da un framework a un COPIONE, in un gesto: progetto, flow applicato e — di
  // default — il copy scritto dall'AI col metodo giusto: la struttura viene dal
  // framework (ogni sezione sa il suo compito), la lingua viene dalla Bibbia
  // (le parole del cliente, l'angolo, il prodotto). Prima questo bottone
  // lasciava le sezioni vuote e il copy andava chiesto sezione per sezione
  // dalla Lavagna: il gesto prometteva un'ad e consegnava un modulo.
  //
  // Se il copy fallisce (Claude non collegato, Bibbia vuota) il progetto RESTA:
  // un passo di testo non si porta via la struttura, e si scrive dalla Lavagna.
  async function partiDa(f: Framework) {
    if (busy) return;
    setBusy(f.id); setErrore(null);
    try {
      const nomeProgetto = nome.trim() || `${f.nome} · ${new Date().toLocaleDateString("it-IT")}`;
      setFase(t("Creo il progetto…"));
      const p = await post("/api/studio/progetto", { nome: nomeProgetto, scheletro: false, ...(lingua ? { lingua } : {}) });
      if (!p.ok) { setErrore(p.error ?? "Progetto non creato"); return; }
      setFase(t("Applico il framework…"));
      const a = await post("/api/studio/flow", { azione: "applica", progetto_id: p.id, flow: f.id });
      if (!a.ok) { setErrore(`Progetto creato ma flow non applicato: ${a.error}`); return; }
      if (copySubito) {
        setFase(t("L'AI scrive il copy dalla tua Bibbia… (mezzo minuto)"));
        const c = await post("/api/studio/flow", {
          azione: "scrivi", progetto_id: p.id,
          ...(angolo.trim() ? { angolo: angolo.trim() } : {}),
        });
        // Il copy che non parte non blocca: si arriva comunque sul progetto,
        // con l'errore vero in mano invece che con una pagina bianca.
        if (!c.ok) setErrore(`${t("Struttura pronta; il copy non è partito:")} ${c.error}`);
      }
      router.push(`/studio/${p.id}`);
    } finally { setBusy(null); setFase(null); }
  }

  return (
    <div className="fw">
      {errore && <div className="mk-errore">{errore}</div>}
      {angoloIniziale && (
        <p className="fw-angolo">Angolo scelto: <b>«{angoloIniziale}»</b> — apri una struttura e il copy si scrive su questo angolo.</p>
      )}

      <div className="fw-grid">
        {framework.map((f) => {
          const su = aperto === f.id;
          return (
            <div key={f.id} className={`fw-card ${su ? "on" : ""}`}>
              <button className="fw-head" type="button" onClick={() => { setAperto(su ? null : f.id); setNome(""); }}>
                <b>{t(f.nome)}</b>
                <em className="fw-fonte">{f.fonte}</em>
                <span className="fw-quando">{t(f.quando)}</span>
                <span className="fw-meta">{f.sezioni.length} {t("sezioni")} · ~{f.durata}s</span>
              </button>

              {su && (
                <div className="fw-corpo">
                  <ol className="fw-sezioni">
                    {f.sezioni.map((s, i) => (
                      <li key={`${s.label}-${i}`}>
                        <b>{t(s.label)}{(s.battute ?? 1) > 1 ? <i className="fw-batt"> ×{s.battute}</i> : null}</b>
                        <span className="fw-dur">{s.durata}s</span>
                        <em>{t(s.obiettivo)}</em>
                      </li>
                    ))}
                  </ol>

                  <div className="fw-parti">
                    <input value={nome} onChange={(e) => setNome(e.target.value)}
                      placeholder={t("Il nome della tua ad (vuoto: lo mette il framework)")} />
                    <input value={angolo} onChange={(e) => setAngolo(e.target.value)}
                      placeholder={t("Angolo — vuoto: lo prende dalla Bibbia")} />
                    <select value={lingua} onChange={(e) => setLingua(e.target.value)}
                      title={t("In che lingua parlano le clip")}>
                      <option value="">🗣 {linguaBrand ? `${t("— del brand")}: ${nomeLingua(linguaBrand)}` : t("Lingua del brand")}</option>
                      {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
                    </select>
                    <button className="sb-all" type="button" disabled={busy === f.id}
                      onClick={() => void partiDa(f)}>
                      {busy === f.id ? (fase ?? t("Creo…")) : copySubito ? `✍ ${t("Scrivi l'ad con questo")}` : `✨ ${t("Parti da questo")}`}
                    </button>
                  </div>
                  <label className="fw-copysubito">
                    <input type="checkbox" checked={copySubito} onChange={(e) => setCopySubito(e.target.checked)} />
                    <span>
                      <b>{t("Copy scritto subito dall'AI")}</b>
                      <em>{t("La struttura viene dal framework, la lingua dalla tua Bibbia: le parole del cliente, l'angolo, il prodotto. Costa millesimi, e ogni battuta la rivedi prima di generare qualunque cosa.")}</em>
                    </span>
                  </label>
                  <p className="fw-nota">
                    {t("Ogni sezione sa già il suo compito nella vendita: l'AI non riceve «scrivi la scena 4», riceve l'obiettivo di quella posizione. Il copy si rivede nella Lavagna — è l'unico passo dove una revisione costa zero.")}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
