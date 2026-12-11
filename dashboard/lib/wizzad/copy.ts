// Il copy della guida (passo 3): tre angoli, «riscrivilo tu», fedele o
// adattata, promessa corretta, formato pronto con copy dalla Bibbia.
// Puro: i prompt si costruiscono qui, la risposta del modello si LEGGE qui e
// si rifiuta se non regge. La rotta chiama il modello; questo decide se
// quello che torna si può usare.

import { parole, promessaDiGuadagno, secondiDi, dividi, type Battuta } from "./copione";

export type Fedelta = "fedele" | "adattata";

export const FEDELTA: { id: Fedelta; nome: string; testo: string }[] = [
  { id: "adattata", nome: "Adattata a noi", testo: "Stessa struttura e stesso ritmo, ma con il nostro prodotto e le nostre parole." },
  { id: "fedele", nome: "Fedele all'originale", testo: "Resta il più vicino possibile al testo di partenza." },
];

export type Modo = "piu-corto" | "piu-semplice" | "piu-diretto" | "altro-gancio" | "senza-promessa";

export const MODI: { id: Modo; nome: string }[] = [
  { id: "piu-corto", nome: "Più corto" },
  { id: "piu-semplice", nome: "Più semplice" },
  { id: "piu-diretto", nome: "Più diretto" },
  { id: "altro-gancio", nome: "Altro gancio" },
];

const ISTRUZIONE: Record<Modo, string> = {
  "piu-corto": "Accorcia: stesso senso, meno parole. Deve essere almeno un quarto più corta.",
  "piu-semplice": "Semplifica: parole di tutti i giorni, frasi brevi, niente giri.",
  "piu-diretto": "Rendila più diretta: parla subito al cliente, dai del tu, vai al punto.",
  "altro-gancio": "Cambia il gancio: un'altra apertura che ferma lo scorrimento, stesso messaggio.",
  "senza-promessa": "Togli la promessa di guadagno (cifre guadagnate, «fatturi», «soldi facili», «X € al mese»). Resta il beneficio vero e verificabile, senza cifre di guadagno.",
};

export type Contesto = {
  prodotto?: string;      // cosa vendiamo, dalla Bibbia
  angolo?: string;
  fedelta?: Fedelta;
  copy?: Battuta[];       // il copy intero, per non rompere il filo
};

const REGOLE = [
  "Scrivi in italiano parlato, come lo direbbe una persona in camera.",
  "Niente promesse di guadagno, niente cifre inventate, niente effetti da pubblicità.",
  "Se un dato non lo conosci non inventarlo.",
];

export function promptRiscrivi(b: { i: number; testo: string }, modo: Modo, c: Contesto): { system: string; user: string } {
  const filo = (c.copy ?? []).map((x, n) => `${n + 1}. ${x.testo || "(vuota)"}`).join("\n");
  return {
    system: [
      "Riscrivi UNA battuta di un copy per un video. Rispondi solo con la battuta nuova, senza virgolette né spiegazioni.",
      ...REGOLE,
      c.fedelta === "fedele" ? "Resta fedele alla battuta di partenza: cambia solo ciò che l'istruzione chiede." : "Puoi usare le parole del nostro prodotto invece di quelle dell'originale.",
    ].join("\n"),
    user: [
      c.prodotto ? `Prodotto: ${c.prodotto}` : "",
      c.angolo ? `Angolo: ${c.angolo}` : "",
      filo ? `Copy intero:\n${filo}` : "",
      `Battuta ${b.i + 1} da riscrivere: «${b.testo}»`,
      `Istruzione: ${ISTRUZIONE[modo]}`,
    ].filter(Boolean).join("\n\n"),
  };
}

/** Pulisce e controlla la risposta. Un testo che non regge si rifiuta con il motivo. */
export function leggiRiscrittura(risposta: string, originale: string, modo: Modo): { ok: true; testo: string } | { ok: false; errore: string } {
  const t = String(risposta ?? "").trim().replace(/^[«"“'`]+|[»"”'`]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t) return { ok: false, errore: "Il modello non ha restituito niente." };
  if (t.length > 600) return { ok: false, errore: "La battuta nuova è troppo lunga." };
  if (promessaDiGuadagno(t)) return { ok: false, errore: "La battuta nuova contiene ancora una promessa di guadagno." };
  if (modo === "piu-corto" && parole(t) >= parole(originale)) return { ok: false, errore: "La battuta nuova non è più corta." };
  if (t.toLowerCase() === originale.trim().toLowerCase()) return { ok: false, errore: "La battuta nuova è uguale a quella di prima." };
  return { ok: true, testo: t };
}

export function promptAngoli(c: Contesto): { system: string; user: string } {
  return {
    system: [
      "Proponi TRE angoli diversi per un'ad video, per fare un test. Un angolo è il motivo per cui il cliente dovrebbe ascoltare.",
      'Rispondi solo con un array JSON di tre stringhe, ognuna sotto i 140 caratteri. Esempio: ["…","…","…"].',
      ...REGOLE,
    ].join("\n"),
    user: [c.prodotto ? `Prodotto: ${c.prodotto}` : "Prodotto: non dichiarato, resta generico.", c.angolo ? `Angolo già scelto (da non ripetere): ${c.angolo}` : "",
      (c.copy ?? []).length ? `Copy attuale:\n${(c.copy ?? []).map((x) => x.testo).join("\n")}` : ""].filter(Boolean).join("\n\n"),
  };
}

/** Tre angoli esatti, distinti, sotto i 200 caratteri. */
export function leggiAngoli(risposta: string): { ok: true; angoli: string[] } | { ok: false; errore: string } {
  const m = /\[[\s\S]*\]/.exec(String(risposta ?? ""));
  if (!m) return { ok: false, errore: "Gli angoli non sono tornati in forma leggibile." };
  let a: unknown;
  try { a = JSON.parse(m[0]); } catch { return { ok: false, errore: "Gli angoli non sono tornati in forma leggibile." }; }
  if (!Array.isArray(a)) return { ok: false, errore: "Gli angoli non sono tornati in forma leggibile." };
  const visti = new Set<string>();
  const angoli = a.map((x) => String(x ?? "").trim().slice(0, 200)).filter((x) => {
    const k = x.toLowerCase();
    if (!x || visti.has(k) || promessaDiGuadagno(x)) return false;
    visti.add(k); return true;
  });
  return angoli.length >= 3 ? { ok: true, angoli: angoli.slice(0, 3) } : { ok: false, errore: "Non sono usciti tre angoli diversi: riprova." };
}

export function promptScrivi(c: Contesto & { secondi: { min: number; max: number }; formato: string }): { system: string; user: string } {
  return {
    system: [
      `Scrivi il copy parlato di un'ad video in formato «${c.formato}». Una battuta per riga, da 3 a 6 righe, la prima è il gancio e l'ultima l'invito.`,
      `Deve durare fra ${c.secondi.min} e ${c.secondi.max} secondi parlati (circa 2 parole al secondo).`,
      "Rispondi solo con le battute, una per riga, senza numeri né titoli.",
      ...REGOLE,
      "Usa solo quello che sai del prodotto dalla scheda qui sotto.",
    ].join("\n"),
    user: [c.prodotto ? `Scheda del prodotto (Bibbia):\n${c.prodotto}` : "La Bibbia del prodotto è vuota: scrivi un copy generico e metti [MANCA: …] dove serve un dato.", c.angolo ? `Angolo: ${c.angolo}` : ""].filter(Boolean).join("\n\n"),
  };
}

/** Le battute scritte dal modello: divise, senza promesse, entro il tempo del formato. */
export function leggiCopy(risposta: string, secondi: { min: number; max: number }): { ok: true; battute: Battuta[] } | { ok: false; errore: string } {
  const pulito = String(risposta ?? "").split("\n").map((r) => r.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim()).filter(Boolean).join("\n");
  const battute = dividi(pulito, 8);
  if (battute.length < 2) return { ok: false, errore: "Il copy è tornato troppo corto." };
  if (battute.some((b) => promessaDiGuadagno(b.testo))) return { ok: false, errore: "Il copy contiene una promessa di guadagno." };
  const t = battute.reduce((a, b) => a + b.secondi, 0);
  if (t > secondi.max + 6) return { ok: false, errore: "Il copy è più lungo di quanto regge il formato." };
  if (t < Math.max(4, secondi.min - 6)) return { ok: false, errore: "Il copy è più corto di quanto serve al formato." };
  return { ok: true, battute };
}

export { secondiDi };

// ── Il pop-up «dimmi queste due cose, oppure te le creo io» (C16) ──────────

export type ControlloPop = { id: string; etichetta: string; opzioni: { valore: string; etichetta: string }[] };

/** Per ogni scelta ancora vuota, la proposta: la prima opzione sensata. Una scelta fatta non si tocca. */
export function proponiMancanti(controlli: ControlloPop[], scelte: Record<string, string>): { id: string; etichetta: string; valore: string; perche: string }[] {
  return controlli.filter((c) => !scelte[c.id] && c.opzioni.length).map((c) => ({
    id: c.id, etichetta: c.etichetta, valore: c.opzioni[0].valore,
    perche: c.id === "volto" ? "è il primo volto del progetto" : "è la scelta più usata per questo formato",
  }));
}

// ── Le tre cose che si chiedono sopra le scene ──────────────────────────────

export type Broll = "nessuno" | "se-serve" | "ogni-4";
export const BROLL: { id: Broll; nome: string; testo: string }[] = [
  { id: "nessuno", nome: "Nessuno", testo: "Solo la persona che parla." },
  { id: "se-serve", nome: "Solo se serve", testo: "Un inserto dove c'è qualcosa da far vedere." },
  { id: "ogni-4", nome: "Ogni 4 secondi", testo: "Un cambio di immagine ogni 4 secondi circa." },
];
