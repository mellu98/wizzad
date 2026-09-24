"use client";

// «Crea variante»: la stessa ad con l'apertura cambiata.
//
// Il gesto è uno: incolli il copy nuovo e il sistema dice **cosa cambia e cosa
// no**. Le scene con la stessa battuta arrivano nella variante col materiale
// già generato; quelle con una battuta nuova arrivano vuote.
//
// Due passi, e la separazione è tutta la ragione per cui questo pannello
// esiste: prima si GUARDA il piano — costa zero, nessun modello, nessuna
// scrittura — e solo dopo si crea. Il numero da leggere è il risparmio: se una
// variante rigenera tutto, non è una variante, ed è meglio saperlo prima di
// premere che dopo aver pagato nove clip.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

type Riga = {
  tipo: "uguale" | "ritocco" | "cambiata" | "aggiunta" | "fuori";
  da: number | null;
  testo: string;
  testoPrima: string | null;
  sezione: string | null;
  sim: number | null;
  conClip: boolean;
  conFrame: boolean;
};
type Stima = {
  clipRiusate: number; frameRiusati: number; ridoppi: number;
  clipDaFare: number; frameDaFare: number;
  risparmio: number; costo: number;
};
type Piano = {
  piano: Riga[]; uguali: number; ritocchi: number; cambiate: number; aggiunte: number; fuori: number;
  stima: Stima; nome: string; scene: number; stimaRidoppio?: number;
};

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);

const ETICHETTA: Record<Riga["tipo"], { segno: string; label: string }> = {
  uguale: { segno: "=", label: "riusata" },
  // Il segno è un'onda: cambia il suono, non l'immagine.
  ritocco: { segno: "~", label: "parole ritoccate · si ridoppia" },
  cambiata: { segno: "≠", label: "battuta nuova" },
  aggiunta: { segno: "+", label: "scena in più" },
  fuori: { segno: "·", label: "non nel copy" },
};

export default function StudioVariante({ progettoId, nome }: { progettoId: number; nome: string }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [copy, setCopy] = useState("");
  const [taglia, setTaglia] = useState(false);
  const [nomeNuovo, setNomeNuovo] = useState("");
  const [piano, setPiano] = useState<Piano | null>(null);
  // Quando la variante nasce ma la regia non si è scritta (Claude non
  // collegato, chiamata fallita) il progetto c'è comunque: non si porta via un
  // progetto creato per un passo di testo. Si dice, e si apre.
  const [creata, setCreata] = useState<{ id: number; avviso: string } | null>(null);
  const [busy, setBusy] = useState<"" | "confronta" | "crea">("");
  const [err, setErr] = useState<string | null>(null);

  async function chiama(azione: "confronta" | "crea") {
    if (busy) return;
    setBusy(azione); setErr(null);
    try {
      const r = await fetch("/api/studio/variante", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione, progetto_id: progettoId, copy, taglia, nome: nomeNuovo || undefined }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErr(j.error ?? "Non riuscito"); return; }
      if (azione === "confronta") {
        setPiano(j as Piano);
        if (!nomeNuovo) setNomeNuovo(j.nome);
      } else {
        const r = j.regia as { scritte: number; richieste: number; errore: string | null } | undefined;
        if (r?.errore) {
          setCreata({
            id: j.id,
            avviso: `La variante è stata creata con ${j.scene} scene, ma la regia delle ${r.richieste} scene nuove non è stata scritta: ${r.errore}`,
          });
          return;
        }
        router.push(`/studio/${j.id}`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(""); }
  }

  return (
    <>
      <button className="tk-btn sb-var-apri" type="button" onClick={() => setAperto(true)}
        title="Stessa ad, apertura diversa: le scene che non cambiano si riusano con le clip già fatte">
        ⧉ Crea variante
      </button>

      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg">
            <div className="fp-head">
              <h3>Variante di «{nome}»</h3>
              <span className="fp-hint">incolla il copy nuovo: le scene identiche si riusano</span>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>

            <div className="snp snp-dlg-body sb-var">
              <p className="sb-var-nota">
                Una battuta per riga, nell&apos;ordine dell&apos;ad. La numerazione e le etichette
                («1.», «SCENA 2 —») si possono lasciare: vengono via da sole. Il confronto guarda
                le <b>parole</b>, e le divide in tre: battuta <b>identica</b> → la scena arriva col
                frame e la clip già pagati; parole <b>ritoccate</b> sullo stesso visivo → il frame
                resta e la clip si <b>ridoppia</b>; battuta <b>diversa</b> → si rifà tutto, perché
                un frame vecchio sotto una battuta nuova è un&apos;ad in cui il visivo non
                c&apos;entra con quello che si sente.
              </p>

              <textarea className="sb-var-copy" value={copy} rows={10}
                onChange={(e) => { setCopy(e.target.value); setPiano(null); }}
                placeholder={"Tua moglie dorme in un'altra stanza da due anni?\nIl problema è la via aerea che vibra ogni notte.\nIl bite la tiene aperta mentre dormi.\n…"} />

              <label className="sb-var-check">
                <input type="checkbox" checked={taglia}
                  onChange={(e) => { setTaglia(e.target.checked); setPiano(null); }} />
                <span>
                  <b>Taglia le scene che non compaiono nel copy</b>
                  <em>
                    Spento (consigliato): le scene che non trovi nel copy nuovo restano dove sono,
                    col loro materiale. Acceso: la variante ha esattamente le scene che hai
                    incollato, e le altre non ci sono.
                  </em>
                </span>
              </label>

              {err && <div className="mk-errore">{err}</div>}
              {creata && (
                <div className="sb-var-creata">
                  <p>{creata.avviso}</p>
                  <button className="sb-all" type="button" onClick={() => router.push(`/studio/${creata.id}`)}>
                    Apri la variante
                  </button>
                </div>
              )}

              {piano && (
                <>
                  <div className="sb-var-conti">
                    <span className="sb-var-conto ok">
                      <b>{piano.uguali}</b><em>identiche · si riusano</em>
                    </span>
                    {piano.ritocchi > 0 && (
                      <span className="sb-var-conto ok">
                        <b>{piano.ritocchi}</b><em>da ridoppiare · frame tenuto</em>
                      </span>
                    )}
                    <span className="sb-var-conto att">
                      <b>{piano.cambiate}</b><em>battuta cambiata</em>
                    </span>
                    <span className="sb-var-conto att">
                      <b>{piano.aggiunte}</b><em>scene in più</em>
                    </span>
                    <span className="sb-var-conto">
                      <b>{piano.fuori}</b><em>{taglia ? "tagliate" : "tenute così"}</em>
                    </span>
                  </div>

                  <p className={`sb-var-soldi ${piano.stima.risparmio > piano.stima.costo ? "buono" : "caro"}`}>
                    Da rifare: <b>{piano.stima.clipDaFare} clip</b> e {piano.stima.frameDaFare} immagini,
                    circa <b>{eur(piano.stima.costo)}</b>.
                    {piano.stima.ridoppi > 0 && <>
                      {" "}<b>{piano.stima.ridoppi}</b> clip si ridoppiano invece di rifarle
                      ({eur((piano.stimaRidoppio ?? 0.1) * piano.stima.ridoppi)} in tutto).</>}
                    {piano.stima.clipRiusate + piano.stima.ridoppi > 0
                      ? <> Fra clip riusate e ridoppiate ne salvi <b>{piano.stima.clipRiusate + piano.stima.ridoppi}</b> su
                        {" "}{piano.scene}: <b>{eur(piano.stima.risparmio)}</b> che non rispendi.</>
                      : <> Nessuna clip da riusare: questa non è una variante, è un&apos;altra ad — il
                        costo è quello di un progetto nuovo.</>}
                  </p>

                  <div className="sb-var-piano">
                    {piano.piano.map((r, i) => (
                      <div className={`sb-var-riga ${r.tipo}`} key={i}>
                        <span className="sb-var-segno">{ETICHETTA[r.tipo].segno}</span>
                        <span className="sb-var-txt">
                          <b>{r.testo}</b>
                          {r.testoPrima && <em className="sb-var-prima">prima: «{r.testoPrima}»</em>}
                          <em>
                            {r.sezione ? `${r.sezione} · ` : ""}
                            {ETICHETTA[r.tipo].label}
                            {(r.tipo === "cambiata" || r.tipo === "ritocco") && r.sim !== null ? ` · ${r.sim}% in comune` : ""}
                            {(r.tipo === "uguale" || r.tipo === "fuori") && (
                              r.conClip ? " · porta la clip" : r.conFrame ? " · porta l'immagine" : " · niente materiale"
                            )}
                          </em>
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="sb-var-nota">
                    Le scene <b>da ridoppiare</b> arrivano con la clip di prima e lo stato
                    «ritocco»: quella clip pronuncia ancora le parole vecchie, quindi la variante
                    non è pronta finché non premi <b>Ridoppia</b> su ognuna. Il lip-sync rifà la
                    bocca, non il gesto — per questo la soglia è alta, e una scena dubbia finisce
                    fra quelle da rifare invece che qui.
                  </p>
                  <p className="sb-var-nota">
                    Alla creazione: la <b>regia</b> delle {piano.cambiate + piano.aggiunte} scene nuove
                    viene scritta subito dall&apos;AI, col contesto dell&apos;ad intera — comprese le
                    regie delle scene riusate, perché una variante monta insieme clip vecchie e nuove
                    e uno stacco fra due mondi visivi si vede. Costa millesimi.
                    <b> Immagini e clip non partono</b>: le riguardi prima. È l&apos;unico passo in cui
                    una revisione costa zero e salta un conto.
                  </p>
                  <p className="sb-var-nota">
                    La <b>voce unica</b> non si copia: era cronometrata sul copione di prima e con una
                    battuta cambiata i tempi non tornano. Va rifatta nella variante — è una presa
                    sola, e da lì escono anche i sottotitoli.
                  </p>
                </>
              )}
            </div>

            <div className="snp-actions">
              {piano && (
                <input className="sb-var-nome" value={nomeNuovo}
                  onChange={(e) => setNomeNuovo(e.target.value)} placeholder="Nome della variante" />
              )}
              <button className="tk-btn" type="button" onClick={() => setAperto(false)}>Annulla</button>
              <button className="tk-btn" type="button" disabled={!copy.trim() || busy !== ""}
                onClick={() => chiama("confronta")}>
                {busy === "confronta" ? "Confronto…" : piano ? "Riconfronta" : "Confronta"}
              </button>
              {piano && (
                <button className="sb-all" type="button" disabled={busy !== ""}
                  onClick={() => chiama("crea")}>
                  {busy === "crea" ? "Creo e scrivo la regia…" : "Crea la variante"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
