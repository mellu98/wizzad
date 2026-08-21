// Se questi campioni bastano, e cosa manca.
//
// Un clone vale quanto l'audio che lo addestra, e i tre modi di rovinarlo
// sono sempre gli stessi: troppo poco parlato, rumore di fondo, picchi
// tagliati. Il punto di questa funzione è dirlo PRIMA di mandare i file al
// fornitore — un clone brutto non si accorge da solo di essere brutto, e chi
// lo scopre lo scopre dopo aver generato dieci clip.
//
// Funzione pura: riceve misure, restituisce un giudizio. Le misure le prende
// il browser (Web Audio API), che è l'unico posto dove i file sono già
// decodificati — rifarlo sul server vorrebbe dire caricare 300 MB per
// scoprire che non bastavano.

export type MisuraAudio = {
  /** durata totale in secondi di tutti i campioni */
  durataSec: number;
  /** livello medio del rumore nei silenzi, in dBFS (−60 è ottimo, −25 è brutto) */
  rumoreDb: number;
  /** percentuale di campioni al massimo della scala: sopra lo 0,5% si sente */
  clippingPct: number;
  /** quanti file */
  file: number;
};

export type Verdetto = {
  ok: boolean;
  /** 0–100, per la barra */
  punteggio: number;
  /** cosa manca, in italiano, in ordine di gravità */
  problemi: string[];
  /** cosa si guadagna a fare di più */
  consigli: string[];
};

export const MINIMO_SEC = 60;
export const CONSIGLIATO_SEC = 600;
export const MASSIMO_SEC = 7200;

export function giudica(m: MisuraAudio): Verdetto {
  const problemi: string[] = [];
  const consigli: string[] = [];

  if (m.durataSec < MINIMO_SEC) {
    problemi.push(`Servono almeno ${MINIMO_SEC} secondi di parlato: ne hai ${Math.round(m.durataSec)}. Sotto questa soglia il clone somiglia a chiunque.`);
  } else if (m.durataSec < CONSIGLIATO_SEC) {
    consigli.push(`Con ${Math.round(m.durataSec / 60)} minuti il clone funziona; con 10 tiene meglio l'enfasi e le domande.`);
  }
  if (m.durataSec > MASSIMO_SEC) {
    problemi.push("Oltre le 2 ore complessive: togli qualche file, il resto non aggiunge niente.");
  }

  // Il rumore è la cosa che il modello impara per prima, e non si toglie più.
  if (m.rumoreDb > -30) {
    problemi.push(`Troppo rumore di fondo (${Math.round(m.rumoreDb)} dB): il clone imparerà anche quello. Registra in una stanza con tende e tappeti, lontano da ventole e frigo.`);
  } else if (m.rumoreDb > -45) {
    consigli.push("Un po' di rumore di fondo: se puoi, rifai in una stanza più silenziosa — la differenza si sente sulle frasi lente.");
  }

  if (m.clippingPct > 1) {
    problemi.push(`L'audio è tagliato nei picchi (${m.clippingPct.toFixed(1)}%): allontanati dal microfono o abbassa il guadagno. Un picco tagliato diventa un difetto in ogni frase generata.`);
  } else if (m.clippingPct > 0.2) {
    consigli.push("Qualche picco al limite: parla un palmo più lontano dal microfono.");
  }

  if (m.file === 1 && m.durataSec < CONSIGLIATO_SEC) {
    consigli.push("Un file solo: aggiungine altri con toni diversi (una domanda, un elenco, una frase esclamata) — è la varietà che rende il clone credibile, non i minuti.");
  }

  // Il punteggio: la durata pesa metà, il resto è pulizia. Serve a dare una
  // barra che si muove mentre si caricano i file, non a essere esatto.
  const pDurata = Math.min(m.durataSec / CONSIGLIATO_SEC, 1) * 55;
  const pRumore = m.rumoreDb <= -45 ? 30 : m.rumoreDb <= -30 ? 18 : 4;
  const pClip = m.clippingPct <= 0.2 ? 15 : m.clippingPct <= 1 ? 8 : 2;
  const punteggio = Math.round(Math.min(pDurata + pRumore + pClip, 100));

  return { ok: problemi.length === 0, punteggio, problemi, consigli };
}

/**
 * Lo script guidato: frasi che coprono i modi in cui la voce cambia.
 *
 * Non è un testo qualunque. Un clone addestrato solo su affermazioni piatte
 * genera domande piatte, perché non ha mai sentito la persona alzare il tono
 * alla fine di una frase. Qui ci sono domanda, esclamazione, elenco (con le
 * sue pause) e una frase lunga da leggere senza fretta.
 */
export const SCRIPT_GUIDATO: { titolo: string; testo: string; perche: string }[] = [
  {
    titolo: "Come parli normalmente",
    perche: "La base: è il tono in cui starà la maggior parte dell'ad.",
    testo: "Ciao, sono qui per raccontarti una cosa che ho scoperto per caso e che ha cambiato il modo in cui lavoro ogni giorno. Non è complicato, ma quasi nessuno lo fa.",
  },
  {
    titolo: "Una domanda",
    perche: "Senza domande registrate, il clone le legge come affermazioni: il tono non sale mai alla fine.",
    testo: "Ti è mai capitato di provarci mille volte e non ottenere niente? Ma davvero pensi che il problema sia tuo? E se invece fosse tutto il metodo a essere sbagliato?",
  },
  {
    titolo: "Un'esclamazione",
    perche: "L'enfasi: è quello che manca alle voci sintetiche e che fa dire «sembra finto».",
    testo: "Aspetta, guarda qui! Non ci potevo credere nemmeno io. È incredibile quanto sia semplice, davvero!",
  },
  {
    titolo: "Un elenco, con le sue pause",
    perche: "Le pause: il ritmo di un elenco è diverso da quello di una frase, e si impara solo sentendolo.",
    testo: "Ti servono tre cose. La prima: sapere esattamente a chi stai parlando. La seconda: dire una cosa sola, non dieci. La terza, e forse la più importante: ripeterla finché non funziona.",
  },
  {
    titolo: "Una frase lunga, letta piano",
    perche: "La tenuta: sulle frasi lunghe un clone debole perde il timbro a metà.",
    testo: "Quando ho iniziato non avevo niente di tutto questo, e ogni giorno mi sembrava di ricominciare da capo senza capire dove stavo sbagliando, finché non ho smesso di cercare la scorciatoia e ho iniziato a guardare i numeri veri.",
  },
];
