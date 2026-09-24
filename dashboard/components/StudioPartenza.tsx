"use client";

// Il riquadro in cima alla home: «da cosa parti?».
//
// Tre ingressi, perché sono le tre cose che una persona ha in mano quando
// apre lo Studio: un testo, il link di un video, un concorrente da studiare.
// Nessuno dei tre chiede di scegliere prima uno strumento — si incolla, e il
// riquadro propone dove portarlo, col percorso consigliato in cima e le
// alternative accanto. Le regole di instradamento sono in
// `lib/studio/partenza.ts` (puro, provato): qui c'è solo il gesto.
//
// Se il percorso consigliato ha bisogno di un collegamento che manca, lo si
// dice accanto al bottone, PRIMA del clic. Il bottone resta attivo: il testo
// viaggia col passamano, e buttarlo per un collegamento da fare dopo sarebbe
// punire chi l'ha appena incollato.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { lasciaCopione } from "@/lib/passamano";
import { destiniTesto, destiniLink, destinoConcorrente, parole, PAESI_ARCHIVIO, type Destino } from "@/lib/studio/partenza";
import { COLLEGAMENTI, mancaPer, type StatoCollegamenti } from "@/lib/studio/prontezza-conti";

type Scheda = "testo" | "link" | "concorrente";

const SCHEDE: { id: Scheda; nome: string }[] = [
  { id: "testo", nome: "Ho un testo" },
  { id: "link", nome: "Ho un video" },
  { id: "concorrente", nome: "Un concorrente" },
];

export default function StudioPartenza({ stato, lingua }: { stato: StatoCollegamenti; lingua: string }) {
  const router = useRouter();
  const [scheda, setScheda] = useState<Scheda>("testo");
  const [testo, setTesto] = useState("");
  const [mio, setMio] = useState(true);
  const [link, setLink] = useState("");
  const [chi, setChi] = useState("");
  const [paese, setPaese] = useState("IT");

  const destini: Destino[] = useMemo(() => {
    if (scheda === "testo") return destiniTesto(testo, mio, lingua);
    if (scheda === "link") return destiniLink(link);
    const d = destinoConcorrente(chi, paese);
    return d ? [d, { id: "brandtracker", etichetta: "Seguilo nel Brandtracker", perche: "", href: "/studio/brandtracker", serve: [] }] : [];
  }, [scheda, testo, mio, lingua, link, chi, paese]);

  const [primo, ...altri] = destini;
  const manca = primo ? mancaPer(primo.serve, stato) : [];

  function vai(d: Destino) {
    if (d.esterno) { window.open(d.href, "_blank", "noopener,noreferrer"); return; }
    if (d.portaTesto) lasciaCopione(testo, "home");
    router.push(d.href);
  }

  const n = parole(testo);
  const suggerimento = scheda === "testo"
    ? (n === 0 ? "Incolla il copione, il copy di un'ad o il testo di un video." : destini.length === 0 ? "Ancora qualche parola: una frase non è un copione." : null)
    : scheda === "link"
      ? (link.trim() && destini.length === 0 ? "Serve un link https completo: TikTok, YouTube, Instagram, o un file pubblico." : null)
      : null;

  return (
    <section className="sth-parti" aria-labelledby="sth-parti-t">
      <div className="sth-parti-testa">
        <h2 id="sth-parti-t" className="sth-h">Da cosa parti?</h2>
        <div className="stm-segmenti" role="tablist" aria-label="Da cosa parti">
          {SCHEDE.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={scheda === s.id}
              className={scheda === s.id ? "on" : ""} onClick={() => setScheda(s.id)}>{s.nome}</button>
          ))}
        </div>
      </div>

      {scheda === "testo" && (
        <>
          <textarea className="sth-campo" rows={4} value={testo} onChange={(e) => setTesto(e.target.value)}
            placeholder="Incolla qui il testo: il tuo copione, il copy di un'ad che hai visto, la trascrizione di un video…"
            aria-label="Il testo da cui parti" />
          <div className="sth-riga">
            <span className="sth-domanda" id="sth-chi">Di chi è?</span>
            <div className="stm-scelte" role="radiogroup" aria-labelledby="sth-chi">
              <button type="button" role="radio" aria-checked={mio} className={`stm-chip ${mio ? "on" : ""}`} onClick={() => setMio(true)}>È mio</button>
              <button type="button" role="radio" aria-checked={!mio} className={`stm-chip ${!mio ? "on" : ""}`} onClick={() => setMio(false)}>Di un concorrente o di un altro</button>
            </div>
            {n > 0 && <span className="sth-conta">{n} parole</span>}
          </div>
        </>
      )}

      {scheda === "link" && (
        <>
          <input className="stm-input sth-campo" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)}
            placeholder="https://www.tiktok.com/… · https://www.youtube.com/… · un link dell'Ad Library"
            aria-label="Link del video" />
          <p className="sth-nota">Il file è sul computer? Caricalo in <Link href="/studio/strumenti/riadatta">Riadatta</Link> o in <Link href="/studio/strumenti/trascrivi">Trascrivi</Link>; per portarlo in un&apos;altra lingua c&apos;è <Link href="/studio/doppia">Traduci</Link>.</p>
        </>
      )}

      {scheda === "concorrente" && (
        <div className="sth-riga">
          <input className="stm-input sth-campo" value={chi} onChange={(e) => setChi(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && primo) vai(primo); }}
            placeholder="Il nome del brand, una parola («bite russare»), o il link della sua pagina"
            aria-label="Concorrente o parola da cercare" />
          <select className="sb-mani" value={paese} onChange={(e) => setPaese(e.target.value)} aria-label="Paese">
            {PAESI_ARCHIVIO.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </div>
      )}

      {suggerimento && <p className="sth-nota">{suggerimento}</p>}

      {primo && (
        <div className="sth-azioni">
          <div className="sth-consiglio">
            <button className="btn primary" type="button" onClick={() => vai(primo)}>
              {primo.etichetta} {primo.esterno ? "↗" : "→"}
            </button>
            {primo.perche && <span className="sth-perche">{primo.perche}</span>}
            {manca.length > 0 && (
              <span className="sth-manca">Serve {manca.map((m) => COLLEGAMENTI[m.id].nome).join(" e ")}: <Link href={manca[0].href}>{manca[0].azione} →</Link></span>
            )}
          </div>
          {altri.length > 0 && (
            <div className="sth-altre">
              <span>oppure</span>
              {altri.map((d) => (
                <button key={d.id} type="button" className="btn ghost" onClick={() => vai(d)}>{d.etichetta} {d.esterno ? "↗" : "→"}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
