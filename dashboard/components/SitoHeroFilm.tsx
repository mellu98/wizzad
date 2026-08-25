"use client";

// La parte destra della hero: i risultati finali, non un mock. Quattro righe
// di stili — lo stesso avatar, mondi diversi — attaccati senza spazi, con gli
// angoli tagliati, che scorrono da sole in direzioni alternate e si
// trascinano col drag. Le sfumature ai bordi le fa la mask del contenitore.
//
// Il movimento è un solo requestAnimationFrame per tutte le righe: ogni riga
// ha una posizione in pixel che avanza col suo verso; il drag la sposta
// direttamente e mette in pausa la deriva finché il dito è giù. Il contenuto
// è duplicato due volte e la posizione è normalizzata modulo una copia:
// il nastro non ha mai un bordo.

import { useEffect, useRef } from "react";

// Gli stili veri generati nello Studio (stesse immagini della vecchia
// striscia): la prova è vederli uno attaccato all'altro.
const STILI: { file: string; label: string }[] = [
  { file: "ugc", label: "UGC reale" },
  { file: "podcast", label: "Podcast clip" },
  { file: "clay-puppet", label: "Claymation" },
  { file: "skeleton-cinema", label: "Scheletro cinematografico" },
  { file: "paper-collage", label: "Collage editoriale" },
  { file: "miniatura", label: "Miniatura tilt-shift" },
  { file: "animation2d", label: "2D animato" },
  { file: "feltro", label: "Feltro e lana" },
  { file: "unboxing", label: "Unboxing" },
  { file: "skeleton-vestito", label: "Scheletro vestito" },
  { file: "clay-pulita", label: "Clay pulita" },
  { file: "paper-origami", label: "Origami" },
  { file: "asmr", label: "ASMR macro" },
  { file: "paper-cutout", label: "Ritaglio piatto" },
  { file: "talking-object", label: "Oggetto parlante" },
  { file: "skeleton-mascotte", label: "Mascotte tenera" },
  { file: "singing", label: "Jingle cantato" },
  { file: "tipografia", label: "Tipografia cinetica" },
  { file: "paper-stopmotion", label: "Stop-motion di carta" },
  { file: "clay-premium", label: "Plasticine da studio" },
];

// Quattro righe da cinque, sfalsate: la stessa riga non riparte mai con la
// stessa immagine della riga sopra.
const RIGHE = [0, 1, 2, 3].map((r) =>
  Array.from({ length: 5 }, (_, i) => STILI[(r * 5 + i * 3) % STILI.length]),
);

// px al secondo della deriva; il verso si alterna per riga.
const VELOCITA = [22, -17, 19, -24];

// Quante volte la sequenza si ripete nel nastro. Con due sole copie il
// full-bleed scopriva il bordo: una copia (~520px) era più stretta del
// contenitore, e appena la deriva avanzava restavano i buchi a destra.
// Cinque copie coprono anche gli ultrawide; il modulo resta su UNA copia.
const COPIE = 5;

export default function SitoHeroFilm() {
  const righe = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const pos = VELOCITA.map(() => 0);
    const inDrag = VELOCITA.map(() => false);
    const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let prima = performance.now();

    const applica = (i: number) => {
      const el = righe.current[i];
      if (!el) return;
      const copia = el.scrollWidth / COPIE;
      if (copia > 0) {
        pos[i] = ((pos[i] % copia) + copia) % copia;
        el.style.transform = `translateX(${-pos[i]}px)`;
      }
    };

    const passo = (t: number) => {
      const dt = Math.min(0.05, (t - prima) / 1000);
      prima = t;
      VELOCITA.forEach((v, i) => {
        if (!inDrag[i] && !fermo) pos[i] += v * dt;
        applica(i);
      });
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);

    // Il drag: pointer events sul contenitore della riga. Muovere il dito
    // sposta la posizione; la deriva riparte al rilascio.
    const stacchi: (() => void)[] = [];
    righe.current.forEach((el, i) => {
      if (!el) return;
      const zona = el.parentElement as HTMLElement;
      let ultimaX = 0;
      const giu = (e: PointerEvent) => {
        inDrag[i] = true;
        ultimaX = e.clientX;
        zona.setPointerCapture(e.pointerId);
        zona.classList.add("in-drag");
      };
      const muove = (e: PointerEvent) => {
        if (!inDrag[i]) return;
        pos[i] -= e.clientX - ultimaX;
        ultimaX = e.clientX;
        applica(i);
      };
      const su = (e: PointerEvent) => {
        inDrag[i] = false;
        zona.classList.remove("in-drag");
        if (zona.hasPointerCapture(e.pointerId)) zona.releasePointerCapture(e.pointerId);
      };
      zona.addEventListener("pointerdown", giu);
      zona.addEventListener("pointermove", muove);
      zona.addEventListener("pointerup", su);
      zona.addEventListener("pointercancel", su);
      stacchi.push(() => {
        zona.removeEventListener("pointerdown", giu);
        zona.removeEventListener("pointermove", muove);
        zona.removeEventListener("pointerup", su);
        zona.removeEventListener("pointercancel", su);
      });
    });

    return () => { cancelAnimationFrame(raf); stacchi.forEach((s) => s()); };
  }, []);

  return (
    <div className="lp2-film-hero" aria-label="Risultati generati nello Studio: lo stesso avatar in venti stili. Trascina per scorrere.">
      {RIGHE.map((riga, r) => (
        <div className="lp2-film-zona" key={r}>
          <div className="lp2-film-nastro" ref={(el) => { righe.current[r] = el; }}>
            {Array.from({ length: COPIE }, () => riga).flat().map((x, i) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img key={i} src={`/sito/marquee/${x.file}.webp`} alt={i < riga.length ? `Stile ${x.label}` : ""}
                loading={r < 2 ? "eager" : "lazy"} draggable={false} width={112} height={150} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
