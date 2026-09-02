// Dove un inserto (b-roll) aiuta a vendere, e dove toglie.
//
// La regola generale sta già in `broll.ts`: un inserto serve dove c'è
// qualcosa da FAR VEDERE, e su una battuta emotiva toglie la faccia di chi
// parla. Ma «emotiva» o «da far vedere» non si indovina dalla battuta sola:
// lo dice la POSIZIONE nella vendita. Un hook è sempre faccia (i primi due
// secondi decidono, e un inserto lì è un'ad che apre senza nessuno); il
// meccanismo è sempre da mostrare (è la parte noiosa nel parlato e la più
// guardabile in immagine); la testimonianza è faccia; la dimostrazione è
// prodotto; il prezzo è una card del montaggio, non una clip.
//
// Qui la sezione del flow (o il beat, quando la scena non ha sezione) dice
// prima del modello se l'inserto è SÌ, NO o FORSE, e cosa mostrare. Il
// modello sceglie fra i FORSE e riempie i SÌ; i NO non li vede nemmeno.
//
// Funzioni pure: le prove stanno in `scripts/prova-broll-regole.ts`.

export type Inserto = "si" | "no" | "forse";

export type RegolaInserto = {
  inserto: Inserto;
  /** cosa mostrare, quando è sì o forse (in italiano: è un suggerimento per il modello) */
  cosa: string | null;
  /** perché, detto a chi guarda */
  motivo: string;
};

// Per famiglia di sezione: l'id della sezione viene da `flows.ts`.
const PER_SEZIONE: Record<string, RegolaInserto> = {
  // Il meccanismo e la causa: la parte da VEDERE
  meccanismo_problema: { inserto: "si", cosa: "la causa fisica: dentro il corpo, l'oggetto, lo schema che spiega perché", motivo: "la causa si capisce vedendola, non sentendola" },
  meccanismo_unico: { inserto: "si", cosa: "il meccanismo in azione: dentro, in movimento, con la scala giusta", motivo: "è la parte più guardabile dell'ad" },
  come_funziona: { inserto: "si", cosa: "le mani che usano il prodotto, passo per passo", motivo: "l'uso si mostra" },
  facile: { inserto: "si", cosa: "il gesto semplice, in un'inquadratura sola", motivo: "«facile» va dimostrato, non dichiarato" },
  dimostrazione: { inserto: "si", cosa: "il prodotto che fa la cosa, prima/dopo se c'è", motivo: "è la dimostrazione: la clip È l'inserto" },
  hook_dimostrazione: { inserto: "si", cosa: "l'effetto visibile nei primi due secondi", motivo: "questo hook vive dell'immagine" },
  caratteristiche: { inserto: "si", cosa: "il dettaglio del prodotto, macro", motivo: "una caratteristica è un dettaglio da vedere" },
  prodotto: { inserto: "si", cosa: "il prodotto in mano o in scena, pulito", motivo: "quando entra il prodotto si vede il prodotto" },
  svolta_prodotto: { inserto: "si", cosa: "l'ingresso del prodotto, come una rivelazione", motivo: "la svolta è visiva" },
  prima_dopo: { inserto: "si", cosa: "il prima e il dopo affiancati o in stacco", motivo: "prima/dopo esiste solo in immagine" },
  studi: { inserto: "si", cosa: "la pagina dello studio, il grafico, il numero grande", motivo: "una prova scritta si mostra" },
  media: { inserto: "si", cosa: "i loghi o le testate, senza testo leggibile inventato", motivo: "«ne hanno parlato» si prova con l'immagine" },
  prova_sociale: { inserto: "si", cosa: "i numeri grandi, le recensioni a scorrere", motivo: "i numeri si vedono" },
  migliaia: { inserto: "si", cosa: "tante persone, tanti pacchi, tante recensioni", motivo: "la quantità è un'immagine" },
  difese_nemico: { inserto: "si", cosa: "le difese fisiche del cattivo, che poi cederanno", motivo: "devono essere viste per essere viste cadere" },
  squadra_ingredienti: { inserto: "si", cosa: "un ingrediente per volta, col suo compito", motivo: "ogni ingrediente è un'immagine" },
  contenitore: { inserto: "si", cosa: "il prodotto che contiene i personaggi", motivo: "è l'immagine che chiude l'architettura" },
  vs_competizione: { inserto: "si", cosa: "il confronto fianco a fianco", motivo: "un confronto è visivo" },
  perche_altri_falliscono: { inserto: "forse", cosa: "l'alternativa che fallisce, il gesto inutile", motivo: "aiuta se c'è un oggetto da mostrare" },
  il_conteggio: { inserto: "si", cosa: "il conteggio che sale, gli oggetti che si accumulano", motivo: "contare è vedere" },
  bonus: { inserto: "si", cosa: "i bonus uno per uno, come oggetti", motivo: "un bonus non visto non vale" },
  regalo: { inserto: "forse", cosa: "il pacco che arriva a un'altra persona", motivo: "aiuta se il regalo si vede" },
  aov: { inserto: "forse", cosa: "il pacco da due, il set", motivo: "solo se c'è una confezione da mostrare" },

  // Prezzo, garanzia, urgenza: card del montaggio, non clip
  sconto: { inserto: "no", cosa: null, motivo: "il prezzo è una scritta del montaggio: un inserto qui è una clip pagata per una card" },
  garanzia: { inserto: "no", cosa: null, motivo: "la garanzia è una card e una faccia che rassicura" },
  urgenza: { inserto: "no", cosa: null, motivo: "l'urgenza la porta la voce" },
  cod_fiducia: { inserto: "no", cosa: null, motivo: "pagare alla consegna è una rassicurazione detta in faccia" },
  cta: { inserto: "no", cosa: null, motivo: "la CTA è la persona che ti guarda" },
  cta_urgenza: { inserto: "no", cosa: null, motivo: "la CTA è la persona che ti guarda" },
  cta_identita: { inserto: "no", cosa: null, motivo: "la CTA è la persona che ti guarda" },
  cta_seconda: { inserto: "no", cosa: null, motivo: "la CTA è la persona che ti guarda" },
  outro_frase: { inserto: "no", cosa: null, motivo: "la chiusura è faccia" },

  // Testimonianza e autorità: la faccia È la prova
  testimonianze: { inserto: "no", cosa: null, motivo: "una testimonianza senza volto non è una testimonianza" },
  testimonianze_simili: { inserto: "no", cosa: null, motivo: "una testimonianza senza volto non è una testimonianza" },
  hook_testimonianza: { inserto: "no", cosa: null, motivo: "l'hook testimonianza vive del volto" },
  autorita: { inserto: "no", cosa: null, motivo: "l'autorità è una persona che parla" },
  reazione: { inserto: "no", cosa: null, motivo: "la reazione è un volto" },
  confessione: { inserto: "no", cosa: null, motivo: "la confessione la fa il personaggio, in faccia" },

  // Emotivo: faccia
  non_e_colpa_tua: { inserto: "no", cosa: null, motivo: "è un momento emotivo: la faccia vende" },
  specchio: { inserto: "no", cosa: null, motivo: "lo specchio è chi guarda che si riconosce nel volto" },
  appartenenza: { inserto: "no", cosa: null, motivo: "l'invito lo fa una persona" },
  identita_target: { inserto: "no", cosa: null, motivo: "«per chi è» si dice guardando in camera" },
  scetticismo: { inserto: "no", cosa: null, motivo: "anticipare lo scetticismo è un dialogo, in faccia" },
  obiezioni: { inserto: "no", cosa: null, motivo: "le obiezioni si smontano in faccia" },

  // Problema e agitazione: forse, con una metafora
  problema: { inserto: "forse", cosa: "il sintomo o la scena del problema, senza il personaggio che parla", motivo: "aiuta se il problema ha una scena riconoscibile" },
  pain_points: { inserto: "forse", cosa: "il momento della giornata in cui fa male", motivo: "aiuta se il dolore ha un luogo" },
  peggiora: { inserto: "forse", cosa: "il gesto sbagliato che peggiora", motivo: "aiuta se c'è un gesto da mostrare" },
  conseguenze: { inserto: "forse", cosa: "la conseguenza visibile", motivo: "aiuta se la conseguenza si vede" },
  future_pacing: { inserto: "forse", cosa: "la vita dopo: la scena serena, senza il personaggio che parla", motivo: "il futuro si immagina meglio vedendolo" },
  benefici: { inserto: "forse", cosa: "un beneficio alla volta, come scena vissuta", motivo: "aiuta se il beneficio ha una scena" },
  viaggio: { inserto: "forse", cosa: "le tappe del viaggio, i tentativi", motivo: "aiuta se il viaggio ha oggetti" },
  scoperta: { inserto: "forse", cosa: "il momento della scoperta", motivo: "aiuta se c'è una cosa scoperta da vedere" },
  info_shock: { inserto: "forse", cosa: "il dato che spiazza, in immagine", motivo: "aiuta se l'informazione ha una forma" },
  la_lacuna: { inserto: "forse", cosa: "il buco, lo spazio vuoto", motivo: "aiuta se la mancanza si vede" },
  assaggio: { inserto: "forse", cosa: "un pezzo del risultato", motivo: "aiuta se l'assaggio è visivo" },

  // Storia e autorità raccontata: faccia, con qualche forse
  autorita_incubo: { inserto: "forse", cosa: "la scena dell'incubo, senza il personaggio che parla", motivo: "aiuta se l'incubo ha un'immagine" },
  un_caso: { inserto: "no", cosa: null, motivo: "l'incontro con una persona si racconta in faccia" },
  cospirazione: { inserto: "forse", cosa: "chi ci guadagna: l'oggetto, il documento, l'industria", motivo: "aiuta se il «perché non te l'hanno detto» ha una forma" },
  buona_notizia: { inserto: "no", cosa: null, motivo: "la buona notizia si dà guardando in camera" },
  presupporre: { inserto: "forse", cosa: "il prodotto già in uso, come fosse normale", motivo: "presupporre l'acquisto è vedere il dopo" },
  altruismo: { inserto: "forse", cosa: "dove va il contributo, in immagine", motivo: "aiuta se la restituzione si vede" },
  big_promise: { inserto: "no", cosa: null, motivo: "la grande promessa la fa una persona, in faccia" },
  scala_inizio: { inserto: "forse", cosa: "il primo gradino, l'oggetto piccolo", motivo: "la scala è visiva se ogni gradino ha una cosa" },
  scala_mezzo: { inserto: "forse", cosa: "l'escalation: la cosa che cresce", motivo: "la scala è visiva se ogni gradino ha una cosa" },
  scala_payoff: { inserto: "si", cosa: "il payoff: il risultato grande, in una immagine sola", motivo: "il payoff è l'immagine finale" },
  io_sono: { inserto: "no", cosa: null, motivo: "il cattivo si presenta in faccia" },
  io_faccio: { inserto: "si", cosa: "quello che il cattivo fa, mostrato", motivo: "«io faccio Y» è un'azione da vedere" },
  quindi_tu: { inserto: "si", cosa: "la conseguenza addosso a chi guarda", motivo: "«a te succede Z» si mostra" },
  rituale: { inserto: "si", cosa: "il gesto del rituale, le mani, la routine", motivo: "un rituale è un gesto" },
  drop_in: { inserto: "no", cosa: null, motivo: "il drop-in è una persona che entra a metà frase" },
  fatto_che_autorizza: { inserto: "forse", cosa: "il fatto, in immagine: il numero, il documento", motivo: "aiuta se il fatto ha una forma" },
  atterraggio_morbido: { inserto: "no", cosa: null, motivo: "l'atterraggio è la voce che si abbassa, in faccia" },
  vendi_il_clic: { inserto: "no", cosa: null, motivo: "vendere il clic è guardare in camera" },
};

// Quando la scena non ha una sezione ma solo il beat (hook/problema/…).
const PER_BEAT: Record<string, RegolaInserto> = {
  hook: { inserto: "no", cosa: null, motivo: "i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno" },
  problema: { inserto: "forse", cosa: "la scena del problema, senza il personaggio che parla", motivo: "aiuta se il problema ha una scena" },
  agitazione: { inserto: "forse", cosa: "il momento in cui fa più male", motivo: "aiuta se il dolore ha un luogo" },
  dimostrazione: { inserto: "si", cosa: "il prodotto che fa la cosa", motivo: "la dimostrazione si mostra" },
  prova: { inserto: "si", cosa: "il numero, lo studio, il prima/dopo", motivo: "una prova si vede" },
  offerta: { inserto: "no", cosa: null, motivo: "il prezzo è una card del montaggio" },
  cta: { inserto: "no", cosa: null, motivo: "la CTA è la persona che ti guarda" },
};

const HOOK: RegolaInserto = { inserto: "no", cosa: null, motivo: "i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno" };
const DEFAULT: RegolaInserto = { inserto: "forse", cosa: null, motivo: "nessuna regola per questa posizione: decide il modello sul contenuto" };

/** La regola per una scena: sezione prima, beat come ripiego, hook sempre no. */
export function regolaInserto(sezioneId: string | null | undefined, beat?: string | null): RegolaInserto {
  const s = String(sezioneId ?? "").trim();
  if (s) {
    if (PER_SEZIONE[s]) return PER_SEZIONE[s];
    if (s.startsWith("hook_")) return HOOK;
  }
  const b = String(beat ?? "").trim().toLowerCase();
  if (b && PER_BEAT[b]) return PER_BEAT[b];
  return DEFAULT;
}

/** Quante sezioni del catalogo hanno una regola: un conto per la prova, così una sezione nuova senza regola si vede. */
export const SEZIONI_CON_REGOLA = Object.keys(PER_SEZIONE).length;
