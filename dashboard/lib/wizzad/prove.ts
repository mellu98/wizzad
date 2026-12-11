// Le quattro immagini di prova (passo 4): prima di pagare la ripresa si
// guarda come verrebbe. Quella scelta diventa il fotogramma di partenza della
// prima scena. Puro: il prompt e il conto; la rotta genera.

export const PROVE_N = 4;

/** Il prompt di una prova: chi, dove, come. Niente scritte, niente effetti. */
export function promptProva(scelte: Record<string, string>, nomeVolto: string | null, variante: number): string {
  const v = ["una luce naturale morbida", "una luce un po' più calda", "una luce frontale neutra", "una luce laterale da finestra"][variante % 4];
  return [
    "Fotogramma di apertura di un video verticale 9:16, ripreso come un selfie in prima persona, realistico, senza ritocchi da pubblicità.",
    nomeVolto ? `La persona è ${nomeVolto}, la stessa delle immagini di riferimento: stesso volto.` : "Una persona sola in camera.",
    scelte.vestito ? `Vestito: ${scelte.vestito}.` : "",
    scelte.luogo ? `Luogo: ${scelte.luogo}.` : "",
    scelte.inquadratura ? `Inquadratura: ${scelte.inquadratura}.` : "",
    `Guarda in camera, bocca chiusa, espressione naturale. ${v}.`,
    "Nessuna scritta, nessun logo, nessun testo nell'immagine.",
  ].filter(Boolean).join(" ");
}

/** Il costo di tutte le prove, in euro, arrotondato al centesimo per eccesso. */
export const euroProve = (stimaImmagine: number, n = PROVE_N) => Math.ceil(stimaImmagine * n * 100) / 100;
