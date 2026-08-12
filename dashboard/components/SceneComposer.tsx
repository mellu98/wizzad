"use client";

import { useRef, useState } from "react";
import { componiRegia, type LayoutScena, type ElementoLayout } from "@/lib/studio/composizione";
import { EMOZIONI } from "@/lib/studio/emozioni";

// La composizione avanzata di una scena.
//
// Una scena a due avatar non si descrive a parole libere: si COMPONE. Qui si
// sceglie chi sta a sinistra e chi a destra, cosa succede da ogni parte, si
// trascina il divisorio e si piazzano gli elementi (prodotto, loghi) nel
// quadro. Dalla struttura esce la regia in inglese — composta in modo
// deterministico, quindi sempre uguale a parità di scelte — che finisce nel
// campo Regia della scena, dove resta modificabile.

type Avatar = { id: number; name: string; conFoto: boolean };

const VUOTO: LayoutScena = {
  tipo: "split", divisorio: 50,
  sinistra: { avatar_id: null, descrizione: "" },
  destra: { avatar_id: null, descrizione: "" },
  posizioni: { davanti: { x: 35, y: 62 }, dietro: { x: 70, y: 32 } },
  elementi: [],
};

export default function SceneComposer({
  layout: iniziale, avatars, refs, formato, nomi, onSalva, onChiudi,
}: {
  layout: LayoutScena | null;
  avatars: Avatar[];
  /** i riferimenti già caricati sulla scena: si piazzano nel quadro */
  refs: string[];
  formato: string;
  nomi: Record<number, string>;
  onSalva: (layout: LayoutScena | null, regia: string | null) => void;
  onChiudi: () => void;
}) {
  const [lay, setLay] = useState<LayoutScena>(iniziale ?? VUOTO);
  const [standard, setStandard] = useState(iniziale == null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<string | null>(null); // "divisorio" | id elemento

  const ratio = formato === "16:9" ? "16 / 9" : formato === "1:1" ? "1 / 1" : "9 / 16";

  // Drag con pointer events: si muove in percentuali del quadro, così la
  // struttura non dipende dai pixel dell'anteprima.
  function puntoPct(e: React.PointerEvent): { x: number; y: number } {
    const r = boxRef.current!.getBoundingClientRect();
    return {
      x: Math.min(Math.max(((e.clientX - r.left) / r.width) * 100, 0), 100),
      y: Math.min(Math.max(((e.clientY - r.top) / r.height) * 100, 0), 100),
    };
  }
  function onMove(e: React.PointerEvent) {
    const id = dragRef.current;
    if (!id || !boxRef.current) return;
    const p = puntoPct(e);
    if (id === "divisorio") {
      setLay((l) => ({ ...l, divisorio: Math.min(Math.max(p.x, 15), 85) }));
    } else if (id === "pos:davanti" || id === "pos:dietro") {
      const k = id === "pos:davanti" ? "davanti" : "dietro";
      setLay((l) => ({ ...l, posizioni: { ...(l.posizioni ?? {}), [k]: { x: p.x, y: p.y } } }));
    } else {
      setLay((l) => ({
        ...l,
        elementi: l.elementi.map((el) => (el.id === id ? { ...el, x: p.x, y: p.y } : el)),
      }));
    }
  }

  const haElemento = (id: string) => lay.elementi.some((e) => e.id === id);
  const toggleElemento = (id: string) =>
    setLay((l) => haElemento(id)
      ? { ...l, elementi: l.elementi.filter((e) => e.id !== id) }
      : { ...l, elementi: [...l.elementi, { id, x: 50, y: 78 }] });

  const lato = (chiave: "sinistra" | "destra", patch: Partial<LayoutScena["sinistra"]>) =>
    setLay((l) => ({ ...l, [chiave]: { ...l[chiave], ...patch } }));

  const etichettaElemento = (e: ElementoLayout) =>
    e.id === "prodotto" ? "🧴" : e.id.startsWith("ref:") ? "🖼" : "✎";

  function salva() {
    if (standard) { onSalva(null, null); return; }
    onSalva(lay, componiRegia(lay, nomi));
  }

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="cmp-dlg">
        <div className="fp-head">
          <h3>Composizione della scena</h3>
          <span className="fp-hint">chi sta dove, il divisorio, gli elementi — la regia esce dalla struttura</span>
          <button className="fp-x" onClick={onChiudi} type="button" aria-label="Chiudi">✕</button>
        </div>

        <div className="cmp-body">
          <div className="cmp-canvas-col">
            <div className="cmp-tipo">
              <button className={`tk-btn ${standard ? "cmp-on" : ""}`} type="button" onClick={() => setStandard(true)}>
                Standard
              </button>
              <button className={`tk-btn ${!standard && lay.tipo === "split" ? "cmp-on" : ""}`} type="button"
                onClick={() => { setStandard(false); setLay((l) => ({ ...l, tipo: "split" })); }}>
                ⧉ Split · due mondi
              </button>
              <button className={`tk-btn ${!standard && lay.tipo === "profondita" ? "cmp-on" : ""}`} type="button"
                title="Stesso spazio, due piani: davanti chi vive il problema, sullo sfondo la situazione che vorrebbe"
                onClick={() => { setStandard(false); setLay((l) => ({ ...l, tipo: "profondita" })); }}>
                ⧅ Profondità · davanti e dietro
              </button>
            </div>

            {standard ? (
              <p className="tk-muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                Scena standard: un&apos;inquadratura sola, la regia si scrive (o si rigenera con ↻) come sempre.
                Salvando così, l&apos;eventuale composizione viene rimossa.
              </p>
            ) : (
              <>
                <div ref={boxRef} className="cmp-canvas" style={{ aspectRatio: ratio }}
                  onPointerMove={onMove}
                  onPointerUp={() => { dragRef.current = null; }}
                  onPointerLeave={() => { dragRef.current = null; }}>
                  {lay.tipo === "split" && (
                    <>
                      <div className="cmp-meta sx" style={{ width: `${lay.divisorio}%` }}>
                        <b>{lay.sinistra.avatar_id ? nomi[lay.sinistra.avatar_id] : "sinistra"}</b>
                      </div>
                      <div className="cmp-meta dx" style={{ left: `${lay.divisorio}%`, width: `${100 - lay.divisorio}%` }}>
                        <b>{lay.destra.avatar_id ? nomi[lay.destra.avatar_id] : "destra"}</b>
                      </div>
                      {/* Il divisorio: si trascina. La posizione è parte della regia. */}
                      <div className="cmp-div" style={{ left: `${lay.divisorio}%` }}
                        onPointerDown={(e) => { dragRef.current = "divisorio"; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}>
                        <span>{Math.round(lay.divisorio)}%</span>
                      </div>
                    </>
                  )}
                  {lay.tipo === "profondita" && (
                    <>
                      {/* Dove stanno i due: davanti grande e nitido, dietro più
                          piccolo. Le posizioni entrano nella regia come zone. */}
                      <button type="button" className="cmp-pos davanti"
                        style={{ left: `${lay.posizioni?.davanti?.x ?? 35}%`, top: `${lay.posizioni?.davanti?.y ?? 62}%` }}
                        title="PRIMO PIANO: trascina dove sta"
                        onPointerDown={(e) => { dragRef.current = "pos:davanti"; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}>
                        👤<em>{lay.sinistra.avatar_id ? nomi[lay.sinistra.avatar_id] : "davanti"}</em>
                      </button>
                      <button type="button" className="cmp-pos dietro"
                        style={{ left: `${lay.posizioni?.dietro?.x ?? 70}%`, top: `${lay.posizioni?.dietro?.y ?? 32}%` }}
                        title="SFONDO: trascina dove sta"
                        onPointerDown={(e) => { dragRef.current = "pos:dietro"; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}>
                        👤<em>{lay.destra.avatar_id ? nomi[lay.destra.avatar_id] : "dietro"}</em>
                      </button>
                    </>
                  )}
                  {lay.elementi.map((e) => (
                    <button key={e.id} type="button" className="cmp-el"
                      style={{ left: `${e.x}%`, top: `${e.y}%` }}
                      title="Trascina per posizionare"
                      onPointerDown={(ev) => { dragRef.current = e.id; (ev.target as HTMLElement).setPointerCapture(ev.pointerId); }}>
                      {etichettaElemento(e)}
                    </button>
                  ))}
                </div>
                <p className="mt-nota">
                  {lay.tipo === "split"
                    ? <>Trascina il <b>divisorio</b> e gli <b>elementi</b>: le posizioni entrano nella regia come zone precise («lower center of the LEFT half»).</>
                    : <>Trascina i <b>due personaggi</b> e gli <b>elementi</b>: davanti nitido e vicino, dietro la situazione desiderata, sfocata quel tanto che basta.</>}
                </p>
              </>
            )}
          </div>

          {!standard && (
            <div className="cmp-lati">
              {(["sinistra", "destra"] as const).map((k) => (
                <div className="cmp-lato" key={k}>
                  <div className="av-sez">
                    {lay.tipo === "profondita"
                      ? (k === "sinistra" ? "● In primo piano (nitido, vicino)" : "○ Sullo sfondo (la situazione desiderata)")
                      : (k === "sinistra" ? "◧ Lato sinistro" : "◨ Lato destro")}
                  </div>
                  <div className="cmp-lato-riga">
                    <select className="sb-voice" value={lay[k].avatar_id ?? ""}
                      onChange={(e) => lato(k, { avatar_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Nessun personaggio</option>
                      {avatars.map((a) => (
                        <option key={a.id} value={a.id} disabled={!a.conFoto}>{a.name}{a.conFoto ? "" : " — senza foto"}</option>
                      ))}
                    </select>
                    {/* Lo stato d'animo del LATO: il confronto vive qui —
                        esausto da una parte, sereno dall'altra. */}
                    <select className="sb-voice" value={lay[k].mood ?? ""}
                      title="Lo stato d'animo di questo personaggio: entra nella regia coi suoi sintomi"
                      onChange={(e) => lato(k, { mood: e.target.value || null })}>
                      <option value="">😐 neutro</option>
                      <optgroup label="Negativi">
                        {EMOZIONI.filter((e) => e.gruppo === "negativa").map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                      </optgroup>
                      <optgroup label="Positivi">
                        {EMOZIONI.filter((e) => e.gruppo === "positiva").map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                      </optgroup>
                    </select>
                  </div>
                  <textarea className="cmp-descr" value={lay[k].descrizione}
                    placeholder={lay.tipo === "profondita"
                      ? (k === "sinistra"
                        ? "Chi vive il problema: es. curvo sul laptop fra tazze e fogli, stressato…"
                        : "La situazione che vorrebbe: es. rilassato in poltrona davanti alla finestra sul mare…")
                      : (k === "sinistra"
                        ? "Cosa succede qui: es. Marco curvo sul laptop, stanza buia, luce fredda del monitor…"
                        : "Cosa succede qui: es. Luca esce dal bar nella luce calda del mattino, rilassato…")}
                    onChange={(e) => lato(k, { descrizione: e.target.value })} />
                </div>
              ))}

              <div className="cmp-elementi">
                <div className="av-sez">Elementi nel quadro</div>
                <label className="ad-prodotto">
                  <input type="checkbox" checked={haElemento("prodotto")} onChange={() => toggleElemento("prodotto")} />
                  🧴 Prodotto <em>si piazza col drag</em>
                </label>
                {refs.map((u, i) => (
                  <label className="ad-prodotto" key={u}>
                    <input type="checkbox" checked={haElemento(`ref:${u}`)} onChange={() => toggleElemento(`ref:${u}`)} />
                    🖼 Riferimento {i + 1} <em>logo o grafica caricata sulla scena</em>
                  </label>
                ))}
                {refs.length === 0 && (
                  <p className="tk-muted" style={{ fontSize: 11.5 }}>
                    I loghi si caricano prima in «Riferimenti scena» sotto la Regia: qui poi si piazzano.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="cmp-foot">
          <button className="tk-btn" type="button" onClick={onChiudi}>Annulla</button>
          <button className="sb-all" type="button" onClick={salva}>
            {standard ? "Salva come standard" : "✓ Componi la regia e salva"}
          </button>
        </div>
      </div>
    </div>
  );
}
