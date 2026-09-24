// Gli strumenti singoli: una funzione, un ingresso, un'uscita.
//
// File PURO — prove in `scripts/prova-casistiche.ts`. È il catalogo che
// leggono la pagina indice (/studio/strumenti), le pagine dei singoli
// strumenti (/studio/strumenti/<id>), la nav e «Cosa vuoi fare».
//
// Ogni strumento dice tre cose prima di tutto il resto — cosa porti, cosa
// esce, cosa costa — perché sono le tre domande che una persona si fa
// davanti a un bottone. Un nome da solo («Scribe», «Lip-sync») le lascia
// tutte aperte.

import type { Collegamento } from "./prontezza-conti";

export type IdStrumento = "riadatta" | "trascrivi" | "voce" | "cambia-voce" | "isola" | "effetti" | "ridoppia";

export type Strumento = {
  id: IdStrumento;
  titolo: string;
  icona: string;
  /** la riga sotto il nome: cosa ci fai, in una riga */
  nota: string;
  porti: string;
  esce: string;
  costo: string;
  serve: Collegamento[];
  meglio: Collegamento[];
};

export const STRUMENTI: Strumento[] = [
  {
    id: "riadatta", titolo: "Riadatta un testo", icona: "⇆",
    nota: "un copy altrui diventa il tuo copione",
    porti: "Il testo di un'ad (tua, di un concorrente, di un altro settore) o il suo video",
    esce: "Il copione per il tuo prodotto, una battuta per riga, pronto a diventare un'ad",
    costo: "Pochi centesimi di testo",
    serve: ["claude"], meglio: ["elevenlabs"],
  },
  {
    id: "trascrivi", titolo: "Trascrivi (speech to text)", icona: "✎",
    nota: "da video o audio a testo, SRT e VTT",
    porti: "Un video, un audio, o un link YouTube/TikTok",
    esce: "Il testo con chi parla e i tempi, e i sottotitoli SRT/VTT da scaricare",
    costo: "Nell'abbonamento ElevenLabs",
    serve: ["elevenlabs"], meglio: [],
  },
  {
    id: "voce", titolo: "Voce da testo", icona: "♪",
    nota: "un testo letto con la voce del brand",
    porti: "La battuta da far dire",
    esce: "Un MP3 con la voce che scegli",
    costo: "Nell'abbonamento ElevenLabs",
    serve: ["elevenlabs"], meglio: [],
  },
  {
    id: "cambia-voce", titolo: "Cambia voce", icona: "⇋",
    nota: "stessa recitazione, un'altra voce",
    porti: "Una registrazione (anche fatta col telefono)",
    esce: "La stessa recitazione, con la voce del brand",
    costo: "Nell'abbonamento ElevenLabs",
    serve: ["elevenlabs"], meglio: [],
  },
  {
    id: "isola", titolo: "Pulisci l'audio", icona: "◌",
    nota: "via rumore, stanza e musica: resta la voce",
    porti: "Un audio o un video con la voce sporca",
    esce: "Solo la voce, come registrata in studio",
    costo: "Nell'abbonamento ElevenLabs",
    serve: ["elevenlabs"], meglio: [],
  },
  {
    id: "effetti", titolo: "Effetti sonori", icona: "✺",
    nota: "un suono da una descrizione",
    porti: "Una descrizione: «pacco che si apre», «sveglia che suona»",
    esce: "Un effetto da 0,5 a 30 secondi, anche in loop",
    costo: "Nell'abbonamento ElevenLabs",
    serve: ["elevenlabs"], meglio: [],
  },
  {
    id: "ridoppia", titolo: "Ridoppia una clip", icona: "◍",
    nota: "battuta nuova, labbra nuove",
    porti: "Una clip e la battuta nuova (o un audio)",
    esce: "La clip che dice la frase nuova, labbra comprese",
    costo: "Dal budget AI, stimato prima di partire",
    serve: ["kie"], meglio: ["elevenlabs"],
  },
];

export const strumento = (id: string | null | undefined): Strumento | null =>
  STRUMENTI.find((s) => s.id === id) ?? null;

export const hrefStrumento = (id: IdStrumento) => `/studio/strumenti/${id}`;
