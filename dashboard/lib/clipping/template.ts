// I formati verticali che reggono nel feed.
//
// Un template non è un filtro: è una decisione di MONTAGGIO — quanta parte del
// quadro prende il parlato, cosa riempie il resto, dove cadono i sottotitoli.
// Sono gli stessi quattro che si vedono in ogni clip che gira, e la scelta
// dipende dal materiale, non dal gusto:
//
//   - il parlato riempie il quadro solo se l'inquadratura originale è già
//     stretta: da un'intervista in campo largo esce una testa piccola;
//   - lo split e lo sfondo sfocato servono a due problemi DIVERSI. Lo split
//     aggiunge un secondo stimolo (il gioco, la clip soddisfacente); lo sfondo
//     sfocato riempie i lati senza aggiungere niente da guardare.
//
// Solo dati e funzioni pure: attraversa il confine client/server.

export type TemplateClip = {
  id: string;
  nome: string;
  icon: string;
  tagline: string;
  /** quando conviene, in una riga */
  quando: string;
  /**
   * Come si divide il quadro 9:16, in percentuale di altezza.
   * `parlato` è la fetta del video sorgente; `sotto` è quello che sta sotto
   * (una seconda clip, o niente). La somma è 100 quando lo split è attivo.
   */
  parlato: number;
  sotto: number;
  /** dove cadono i sottotitoli, in percentuale di altezza dall'alto */
  sottotitoliY: number;
  /** true se richiede una seconda clip di riempimento (B-roll) */
  serveSfondo: boolean;
  /** cosa fare quando manca la seconda clip: la scelta di ripiego dichiarata */
  senzaSfondo?: string;
};

export const TEMPLATE_CLIP: TemplateClip[] = [
  {
    id: "pieno",
    nome: "Pieno",
    icon: "▮",
    tagline: "Il parlato riempie tutto il quadro.",
    quando: "L'inquadratura originale è già stretta sul volto: aggiungere altro toglierebbe soltanto.",
    parlato: 100,
    sotto: 0,
    sottotitoliY: 74,
    serveSfondo: false,
  },
  {
    id: "split",
    nome: "Split",
    icon: "◱",
    tagline: "Parlato sopra, clip soddisfacente sotto.",
    quando: "Il parlato è denso e va tenuto: il secondo stimolo sotto compra i secondi che servono a capirlo.",
    parlato: 55,
    sotto: 45,
    sottotitoliY: 50,
    serveSfondo: true,
    senzaSfondo: "Senza la seconda clip diventa «Pieno»: metà quadro nero non è uno stile.",
  },
  {
    id: "sfocato",
    nome: "Sfondo sfocato",
    icon: "▤",
    tagline: "Il video al centro, i lati riempiti dal suo sfocato.",
    quando: "La sorgente è orizzontale: riempie il verticale senza aggiungere niente da guardare.",
    parlato: 62,
    sotto: 0,
    sottotitoliY: 72,
    serveSfondo: false,
  },
  {
    id: "cornice",
    nome: "Cornice",
    icon: "▣",
    tagline: "Video incorniciato, titolo sopra, spazio sotto per i sottotitoli.",
    quando: "Quando il titolo deve restare leggibile per tutta la clip: è il formato più chiaro dei quattro.",
    parlato: 70,
    sotto: 0,
    sottotitoliY: 82,
    serveSfondo: false,
  },
];

export const TEMPLATE_DEFAULT = "pieno";

export const templateById = (id: string | null | undefined): TemplateClip =>
  TEMPLATE_CLIP.find((t) => t.id === id) ?? TEMPLATE_CLIP[0];
