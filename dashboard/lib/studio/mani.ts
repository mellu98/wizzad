// Cosa fanno le mani, deciso dal contesto invece che chiesto a ogni scena.
//
// La regola «dichiara le mani prima della clip» era giusta nel motivo — non
// dichiarate, il modello ci mette un oggetto a caso, quasi sempre un prodotto
// che non è il nostro — e sbagliata nel gesto: fermare la generazione finché
// una persona non sceglie fra due opzioni, su ogni scena, per un'informazione
// che nel 90% dei casi si LEGGE dalla battuta e dalla regia. E per un
// infobusiness non c'è nessun prodotto da tenere in mano: chiederlo è un
// campo compilato per niente, e una clip bloccata per una domanda che non ha
// senso.
//
// Qui la scelta si deduce, si scrive sulla scena (così resta dichiarata e
// correggibile) e si dichiara il motivo. Una scelta esplicita vince sempre.
//
// Funzione pura: le prove stanno in `scripts/prova-mani.ts`.

export type Mani = "prodotto" | "libere";

export type EsitoMani = {
  mani: Mani;
  /** perché, detto a chi guarda */
  motivo: string;
  /** false quando la scelta era già esplicita sulla scena */
  dedotta: boolean;
};

// Le parole che dicono «il prodotto è in mano»: in italiano nella battuta,
// in inglese nella regia (che è per il modello). Sono radici, non parole
// intere: «mostrando», «shows», «holding» devono agganciare.
const SEGNALI_PRODOTTO_IT = /\b(ti mostro|vi mostro|guarda(te)? (qui|questo|questa)|ecco (qui|il|la|lo)|ce l'ho (qui|in mano)|in mano|tengo|tenendo|mostr(o|a|are|ando)|questa confezione|questo flacone|questa scatola|questo bite|questo prodotto|questa crema|questo integratore|apro (la|il)|unboxing)\b/i;
const SEGNALI_PRODOTTO_EN = /\b(hold(s|ing)? (the|a|up)|in (their|his|her) hand|shows? (the|a) (product|bottle|box|jar|tube|device|pack)|holding (the|a) (product|bottle|box|jar|tube|device|pack)|product in hand|unbox(es|ing)?|the product (is )?visible|presents? the (product|bottle|box|device))\b/i;

// Un INSERTO descrive cosa si vede, e lo descrive quasi sempre in italiano
// («il bite nella custodia sul comodino»): i segnali qui sopra cercano un
// prodotto IN MANO e la regia in inglese, quindi un inserto col prodotto in
// campo tornava «libere» — e con «libere» le foto vere del prodotto non
// entrano come riferimenti: la confezione la inventava il modello. Su un
// inserto basta che il prodotto SI VEDA. Solo sugli inserti: in una battuta
// parlata «la crema che usavo non funzionava» nomina un oggetto senza
// mostrarlo.
const OGGETTO_PRODOTTO = /\b(il (nostro )?prodotto|the product|confezion[ei]|packaging|pack|flacon[ei]|bottigli[ae]|bottle|scatol[ae]|box|barattol[oi]|jar|tubett[oi]|tube|custodi[ae]|case|astucci[oi]|dispositiv[oi]|device|bite|night ?guard|mouth ?guard|cerott[oi]|spray|crem[ae]|sier[oi]|integrator[ei]|capsul[ae]|compress[ae]|pillol[ae])\b/i;

export function deduciMani(i: {
  /** `studio_scenes.shot`: prodotto | libere | non_specificato | null */
  scelta: string | null | undefined;
  speech: string | null | undefined;
  regia: string | null | undefined;
  /** `accounts.tipo_attivita`: ecommerce | infobusiness | … */
  tipoAttivita: string | null | undefined;
  /** il personaggio È il prodotto (oggetto parlante): le mani non esistono */
  prodottoComeVolto?: boolean;
  /** la scena è un inserto b-roll: il suo testo dice cosa si VEDE */
  inserto?: boolean;
}): EsitoMani {
  const scelta = String(i.scelta ?? "").trim();
  if (scelta === "prodotto" || scelta === "libere") {
    return { mani: scelta, motivo: "scelta esplicita sulla scena", dedotta: false };
  }
  if (i.prodottoComeVolto) {
    return { mani: "libere", motivo: "oggetto parlante: il personaggio è il prodotto, non ha mani di cui parlare", dedotta: true };
  }
  const tipo = String(i.tipoAttivita ?? "").trim().toLowerCase();
  if (tipo === "infobusiness") {
    return { mani: "libere", motivo: "infobusiness: non c'è un prodotto fisico da mostrare", dedotta: true };
  }
  const speech = String(i.speech ?? "");
  const regia = String(i.regia ?? "");
  if (SEGNALI_PRODOTTO_IT.test(speech)) {
    return { mani: "prodotto", motivo: "la battuta mostra il prodotto", dedotta: true };
  }
  if (SEGNALI_PRODOTTO_EN.test(regia) || SEGNALI_PRODOTTO_IT.test(regia)) {
    return { mani: "prodotto", motivo: "la regia mette il prodotto in mano", dedotta: true };
  }
  if (i.inserto && OGGETTO_PRODOTTO.test(regia)) {
    return { mani: "prodotto", motivo: "l'inserto mostra il prodotto: le sue foto vere entrano come riferimento", dedotta: true };
  }
  return { mani: "libere", motivo: "nessun segnale di prodotto nella battuta o nella regia: mani libere, nessun oggetto", dedotta: true };
}
