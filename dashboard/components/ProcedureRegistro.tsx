"use client";

// Chi è entrato qui dentro, e per quanto.
//
// Il registro sta CHIUSO di default, ed è una scelta: aperto trasforma una
// pagina di procedure in un pannello di sorveglianza, e chi lo apre lo fa
// per una domanda precisa — «il fornitore l'ha letta o no». Quella domanda
// merita una risposta; il resto del tempo è rumore.
//
// I secondi sono quelli con la scheda visibile: una scheda aperta in secondo
// piano non è lettura, e il numero lo dice sotto.

import { useState } from "react";

type Visita = {
  id: number; email: string; entrato_il: string; secondi: number;
  azioni: string[]; titolo?: string | null;
};

const AZIONE: Record<string, string> = {
  letto: "ha letto", segnato: "ha segnato letta", scritto: "ha scritto", copiato: "ha copiato",
};

function durata(s: number) {
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ProcedureRegistro({ visite }: { visite: Visita[] }) {
  const [aperto, setAperto] = useState(false);
  if (!visite.length) return null;

  // Il riassunto per persona sta in cima: «chi ha letto» è la domanda, la
  // riga per riga è la verifica.
  const per = new Map<string, { visite: number; secondi: number; ultima: string }>();
  for (const v of visite) {
    const k = v.email.toLowerCase();
    const p = per.get(k) ?? { visite: 0, secondi: 0, ultima: v.entrato_il };
    p.visite += 1; p.secondi += v.secondi;
    if (v.entrato_il > p.ultima) p.ultima = v.entrato_il;
    per.set(k, p);
  }
  const persone = [...per.entries()].sort((a, b) => b[1].secondi - a[1].secondi);

  return (
    <section className="kb-reg">
      <button className="kb-reg-testa" type="button" onClick={() => setAperto((a) => !a)}>
        <b>Chi è entrato</b>
        <span>{persone.length} {persone.length === 1 ? "persona" : "persone"} · {visite.length} visite</span>
        <span className="kb-tpl-frec">{aperto ? "▴" : "▾"}</span>
      </button>

      {aperto && (
        <>
          <ul className="kb-reg-somma">
            {persone.map(([email, p]) => (
              <li key={email}>
                <span className="kb-lista-e">{email}</span>
                <span className="kb-lista-n">{durata(p.secondi)} · {p.visite} {p.visite === 1 ? "visita" : "visite"}</span>
                <span className="kb-lista-n">ultima {quando(p.ultima)}</span>
              </li>
            ))}
          </ul>

          <ol className="kb-reg-righe">
            {visite.map((v) => (
              <li key={v.id}>
                <span className="kb-reg-q">{quando(v.entrato_il)}</span>
                <span className="kb-reg-e">{v.email}</span>
                <span className="kb-reg-p">{v.titolo ?? "l'indice"}</span>
                <span className="kb-reg-s">{durata(v.secondi)}</span>
                {v.azioni.length > 0 && (
                  <span className="kb-reg-a">{v.azioni.map((a) => AZIONE[a] ?? a).join(" · ")}</span>
                )}
              </li>
            ))}
          </ol>

          <p className="kb-reg-nota">
            I secondi contano solo il tempo con la scheda davanti: una scheda aperta in secondo
            piano non è lettura, e un numero gonfiato è peggio di nessun numero.
          </p>
        </>
      )}
    </section>
  );
}
