"use client";

// Il markdown che l'AI scrive, reso leggibile.
//
// Un modello scrive `**così**` e `- così` perché è il suo modo di dare
// gerarchia. Stamparlo grezzo in una bolla di chat non è «fedele»: è una
// risposta che sembra rotta. Qui si rende il minimo che serve davvero —
// grassetto, corsivo, `codice`, elenchi puntati e numerati, titoletti — e
// nient'altro.
//
// Nessuna libreria e nessun `dangerouslySetInnerHTML`: il testo diventa
// elementi React. Un renderer che inietta HTML dentro una bolla di chat è
// un buco che si apre da solo il giorno che qualcuno incolla una risposta
// altrui nel filo.

import { Fragment } from "react";

/** Grassetto, corsivo e codice dentro una riga. */
function inline(testo: string, chiave: string): React.ReactNode[] {
  const pezzi: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let ultimo = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(testo))) {
    if (m.index > ultimo) pezzi.push(testo.slice(ultimo, m.index));
    const t = m[0];
    if (t.startsWith("**")) pezzi.push(<b key={`${chiave}-b${i++}`}>{t.slice(2, -2)}</b>);
    else if (t.startsWith("`")) pezzi.push(<code key={`${chiave}-c${i++}`}>{t.slice(1, -1)}</code>);
    else pezzi.push(<i key={`${chiave}-i${i++}`}>{t.slice(1, -1)}</i>);
    ultimo = m.index + t.length;
  }
  if (ultimo < testo.length) pezzi.push(testo.slice(ultimo));
  return pezzi;
}

export default function TestoRicco({ testo }: { testo: string }) {
  const righe = testo.replace(/\r/g, "").split("\n");
  const blocchi: React.ReactNode[] = [];
  let lista: { ord: boolean; voci: string[] } | null = null;

  const chiudiLista = (k: number) => {
    if (!lista) return;
    const El = lista.ord ? "ol" : "ul";
    blocchi.push(
      <El key={`l${k}`} className="tr-lista">
        {lista.voci.map((v, i) => <li key={i}>{inline(v, `l${k}-${i}`)}</li>)}
      </El>,
    );
    lista = null;
  };

  righe.forEach((r, k) => {
    const t = r.trim();
    if (!t) { chiudiLista(k); return; }

    const punto = /^[-*•]\s+(.*)$/.exec(t);
    const numero = /^(\d+)[.)]\s+(.*)$/.exec(t);
    if (punto || numero) {
      const ord = !!numero;
      const voce = (punto ? punto[1] : numero![2]).trim();
      if (!lista || lista.ord !== ord) { chiudiLista(k); lista = { ord, voci: [] }; }
      lista.voci.push(voce);
      return;
    }
    chiudiLista(k);

    const titolo = /^#{1,4}\s+(.*)$/.exec(t);
    if (titolo) { blocchi.push(<p key={k} className="tr-tit">{inline(titolo[1], `t${k}`)}</p>); return; }
    blocchi.push(<p key={k}>{inline(t, `p${k}`)}</p>);
  });
  chiudiLista(righe.length);

  return <Fragment>{blocchi}</Fragment>;
}
