// Quale modello Claude, davvero.
//
// File **puro**, prove in `scripts/prova-claude-modelli.ts`.
//
// Nasce da un caso vero: il connettore del brand `max` aveva salvato
// `opus-5` — che non è un id di modello — e ogni chiamata sarebbe finita in
// un rifiuto del provider. È la stessa famiglia dell'audit sulle colonne: un
// valore in tabella non lo vede nessun typecheck, e il costo si scopre a
// runtime su una funzione che sembrava collegata.
//
// La regola: si accetta come lo scrive una persona, si manda come lo vuole
// il provider, e quando non si riconosce **non si inventa** — si torna al
// predefinito dichiarando che è successo.

/** Gli id che il provider accetta oggi. */
export const MODELLI = [
  "claude-opus-4-8",
  "claude-opus-5",
  "claude-sonnet-5",
  "claude-haiku-4-5",
] as const;

export const MODELLO_DEFAULT = "claude-sonnet-5";

export type Riconoscimento = {
  id: string;
  /** come è stato ricavato: serve a dirlo, non a nasconderlo */
  come: "esatto" | "scritto a mano" | "predefinito";
  /** cosa c'era scritto, quando non era un id valido */
  scritto?: string;
};

const PULISCI = /[\s_.]+/g;

/**
 * L'id da mandare al provider.
 *
 * Riconosce le forme che una persona scrive davvero in un campo di testo —
 * «Opus 5», «opus-5», «sonnet5» — perché quel campo lo compila un umano e
 * non un menu a tendina. Quello che non si riconosce **non diventa un
 * modello a caso**: diventa il predefinito, e la risposta lo dichiara.
 */
export function modelloClaude(scritto: string | null | undefined): Riconoscimento {
  const grezzo = (scritto ?? "").trim();
  if (!grezzo) return { id: MODELLO_DEFAULT, come: "predefinito" };

  const v = grezzo.toLowerCase().replace(PULISCI, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if ((MODELLI as readonly string[]).includes(v)) return { id: v, come: "esatto" };

  // Le forme scritte a mano: famiglia più versione, con o senza prefisso.
  const senzaPrefisso = v.replace(/^claude-/, "");
  const m = senzaPrefisso.match(/^(opus|sonnet|haiku)-?(\d)(?:-?(\d))?$/);
  if (m) {
    const [, fam, maggiore, minore] = m;
    const cerca = minore ? `${fam}-${maggiore}-${minore}` : `${fam}-${maggiore}`;
    const trovato = (MODELLI as readonly string[]).find((x) => x === `claude-${cerca}`);
    if (trovato) return { id: trovato, come: "scritto a mano", scritto: grezzo };
    // Stessa famiglia, versione che non esiste: si prende quella più alta
    // disponibile della famiglia invece di rifiutare — un `opus-6` scritto
    // in anticipo è un errore di battitura, non una richiesta impossibile.
    const stessaFamiglia = (MODELLI as readonly string[]).filter((x) => x.includes(`-${fam}-`));
    if (stessaFamiglia.length) {
      return { id: stessaFamiglia[stessaFamiglia.length - 1], come: "scritto a mano", scritto: grezzo };
    }
  }

  return { id: MODELLO_DEFAULT, come: "predefinito", scritto: grezzo };
}

/** Vero quando quello che è scritto è già un id buono: serve a validare in salvataggio. */
export function modelloValido(scritto: string | null | undefined): boolean {
  return modelloClaude(scritto).come === "esatto";
}
