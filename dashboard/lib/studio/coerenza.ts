/**
 * La coerenza di una serie non si ottiene scrivendo «come nella clip di prima»:
 * ogni generazione è a sé e quella frase non vuol dire niente. Si ottiene
 * allegando SEMPRE le stesse immagini, nello stesso ordine, con le stesse
 * etichette — e il posto dove si vince è l'IMMAGINE, non la clip.
 *
 * Nano Banana 2 accetta 14 riferimenti, Kling ne accetta 2 e il primo è il
 * fotogramma di partenza. Quindi il frame è l'unico punto in cui si può
 * dettare volto, vestiti, luogo, luce e inquadratura tutti insieme: la clip
 * poi eredita. Prima di questo file il codice ne allegava al massimo 8, con
 * sotto-tagli fissi che affamavano il contesto — sei slot buttati su quattordici.
 *
 * Questo modulo è PURO: nessuna query, nessuna fetch. L'allocazione si prova
 * riproducendola, ed è l'unico modo di sapere che venti clip ricevono davvero
 * lo stesso corredo.
 */

/** A cosa serve un riferimento. L'ordine di questo tipo non conta: conta PRIORITA. */
export type Ruolo = "volto" | "set" | "outfit" | "luogo" | "prodotto" | "scena";

export type Riferimento = {
  url: string;
  ruolo: Ruolo;
  /** Cosa dire al modello di questa immagine. Senza, con più immagini allegate, le fonde. */
  etichetta: string;
};

/**
 * Quanti slot spettano a ciascun ruolo quando ce n'è abbondanza.
 * Somma 14, cioè esattamente la capienza del modello immagine di oggi:
 * i numeri non sono un'opinione, sono la divisione di quella capienza.
 *
 * Quattro volti perché quattro angoli diversi (frontale, 3/4 destro,
 * 3/4 sinistro, e uno qualsiasi in più) è la dotazione che tiene il volto:
 * meno di tre e il modello ricostruisce i lati che non ha visto.
 */
export const QUOTE: Record<Ruolo, number> = {
  volto: 4,
  set: 1,
  outfit: 2,
  luogo: 3,
  prodotto: 2,
  scena: 2,
};

/**
 * Chi sopravvive quando gli slot non bastano. L'identità non si negozia:
 * un'ad in cui cambia la faccia non è recuperabile in montaggio, una in cui
 * manca il logo sì.
 */
export const PRIORITA: Ruolo[] = ["volto", "set", "outfit", "luogo", "prodotto", "scena"];

/** Almeno un volto entra sempre, anche a slot esauriti. */
const MINIMO: Partial<Record<Ruolo, number>> = { volto: 1 };

/**
 * Divide `max` slot fra i ruoli presenti.
 *
 * Regole, in ordine:
 *  1. nessun ruolo prende più della sua quota;
 *  2. se la somma sfora, si taglia dal ruolo meno prioritario, uno slot per
 *     volta, e mai sotto il suo minimo;
 *  3. se anche così sfora, si taglia rispettando solo i minimi.
 *
 * Restituisce quanti slot spettano a ciascun ruolo.
 */
export function ripartisci(presenti: Record<Ruolo, number>, max: number): Record<Ruolo, number> {
  const quota = {} as Record<Ruolo, number>;
  for (const r of PRIORITA) quota[r] = Math.min(presenti[r] ?? 0, QUOTE[r]);

  const somma = () => PRIORITA.reduce((s, r) => s + quota[r], 0);

  // Prima passata: si toglie dal fondo, rispettando i minimi.
  for (let i = PRIORITA.length - 1; i >= 0 && somma() > max; i--) {
    const r = PRIORITA[i];
    const min = MINIMO[r] ?? 0;
    while (quota[r] > min && somma() > max) quota[r]--;
  }
  // Seconda passata: se non basta, cadono anche i minimi, sempre dal fondo.
  for (let i = PRIORITA.length - 1; i >= 0 && somma() > max; i--) {
    const r = PRIORITA[i];
    while (quota[r] > 0 && somma() > max) quota[r]--;
  }
  return quota;
}

/**
 * Sceglie i riferimenti da allegare, in ordine deterministico.
 *
 * L'ordine di uscita è quello di PRIORITA, e dentro ogni ruolo è l'ordine in
 * cui sono arrivati: due chiamate con gli stessi ingressi danno la stessa
 * lista, che è la condizione perché venti clip si somiglino.
 *
 * Gli URL duplicati vengono tolti tenendo la prima occorrenza: la stessa foto
 * allegata due volte con due etichette diverse insegna al modello che sono due
 * cose, ed è così che nascono i due prodotti nella stessa inquadratura.
 */
export function allocaSlot(disponibili: Riferimento[], max: number): Riferimento[] {
  if (max <= 0) return [];
  const visti = new Set<string>();
  const puliti = disponibili.filter((r) => {
    if (!r.url || visti.has(r.url)) return false;
    visti.add(r.url);
    return true;
  });

  const presenti = {} as Record<Ruolo, number>;
  for (const r of PRIORITA) presenti[r] = puliti.filter((x) => x.ruolo === r).length;

  const quota = ripartisci(presenti, max);
  const out: Riferimento[] = [];
  for (const r of PRIORITA) {
    out.push(...puliti.filter((x) => x.ruolo === r).slice(0, quota[r]));
  }
  return out;
}

/**
 * Il volto sopravvive all'allocazione?
 *
 * Serve perche' «zero slot» e «nessun riferimento da allegare» sono due cose
 * diverse che producono la stessa lista vuota. Un modello che non accetta
 * riferimenti (in catalogo ce n'e' uno, dichiarato) fa uscire una lista vuota
 * anche quando l'avatar ha sei foto: se nessuno se ne accorge, l'ad si genera
 * con un'altra faccia e il danno si scopre dopo aver pagato tutte le clip.
 *
 * Restituisce true quando c'era un volto da allegare e non ne e' entrato
 * nemmeno uno: in quel caso la generazione va RIFIUTATA, non degradata.
 */
export function perderebbeIlVolto(disponibili: Riferimento[], max: number): boolean {
  const c1 = disponibili.some((r) => r.url && r.ruolo === "volto");
  if (!c1) return false;
  return !allocaSlot(disponibili, max).some((r) => r.ruolo === "volto");
}

/**
 * L'ambiente: la combinazione salvata che tiene insieme una serie.
 * Non è il luogo da solo — è luogo + vestiti + luce + inquadratura, perché
 * cambiarne uno solo fra due clip si vede, e sono i quattro che si dimenticano.
 */
export type Ambiente = {
  nome: string;
  outfit: string | null;
  luogo: string | null;
  luce: string | null;
  inquadratura: string | null;
};

/**
 * Rende l'ambiente in una riga di prompt, sempre nello stesso ordine e con le
 * stesse parole. Il testo è in inglese perché è la lingua delle istruzioni;
 * la battuta resta italiana altrove.
 *
 * Restituisce stringa vuota se non c'è niente da dire: un blocco vuoto nel
 * prompt è peggio di un blocco assente, perché il modello lo riempie.
 */
export function descriviAmbiente(a: Ambiente | null): string {
  if (!a) return "";
  const parti: string[] = [];
  if (a.luogo) parti.push(`Location: ${a.luogo}. The scene happens in this exact place — same room, same layout, same materials.`);
  if (a.outfit) parti.push(`Wardrobe: ${a.outfit}. Identical in every shot: same garments, same colours, same fit.`);
  if (a.luce) parti.push(`Lighting: ${a.luce}. Same direction, same intensity, same colour temperature in every shot.`);
  if (a.inquadratura) parti.push(`Camera: ${a.inquadratura}. Same lens and same camera position; only the action changes between shots.`);
  return parti.join(" ");
}

/**
 * Quale contesto vince quando ce ne sono due.
 *
 * Il SET del progetto è un fotogramma che fissa «vestiti, capelli, luogo, luce
 * e posizione di camera». L'ambiente dichiara le stesse identiche quattro cose,
 * in testo e foto. Sono due sorgenti per lo stesso fatto: se disaccordano — il
 * set mostra un maglione nero e l'ambiente ne descrive uno bianco — il modello
 * riceve una foto che dice A e un testo che dice B, e sceglie lui.
 *
 * Vince il set, e non per anzianità: una foto è prova, una descrizione è
 * un'intenzione. È la stessa regola che vale per il prodotto e per il luogo.
 * Quando c'è il set, l'ambiente tace del tutto — anche le sue foto di outfit,
 * perché due sorgenti fotografiche di vestiti sono peggio di una.
 *
 * Restituisce l'ambiente da usare, oppure null se deve tacere.
 */
export function contestoEffettivo(setUrl: string | null | undefined, ambiente: Ambiente | null): Ambiente | null {
  return setUrl ? null : ambiente;
}

/**
 * La carta d'identità di un avatar: i tratti che vanno RIPETUTI a ogni
 * generazione, perché il modello non ricorda niente fra una chiamata e l'altra.
 *
 * Si ferma ai campi che contano davvero. Una scheda lunga viene compressa dal
 * modello, e ogni generazione ne comprime una parte diversa: è esattamente
 * così che si ottiene un personaggio che cambia faccia.
 */
export type CartaIdentita = {
  eta: string | null;
  corporatura: string | null;
  capelli: string | null;
  tratti: string | null;
  incarnato: string | null;
  occhiali: string | null;
  base: string | null;
};

const CAMPI: [keyof CartaIdentita, string][] = [
  ["eta", "apparent age"],
  ["corporatura", "build"],
  ["capelli", "hair"],
  ["incarnato", "skin"],
  ["tratti", "distinctive features"],
  ["occhiali", "eyewear"],
  ["base", "default clothing"],
];

/**
 * Rende la carta in testo, sempre nello stesso ordine e con le stesse parole.
 * Deterministica di proposito: due parafrasi dello stesso personaggio sono due
 * personaggi, e il modo più semplice per non parafrasare è non generare il testo.
 */
export function cartaTesto(nome: string, c: CartaIdentita | null): string {
  const voci = CAMPI
    .map(([k, et]) => (c?.[k] ? `${et}: ${c[k]}` : null))
    .filter(Boolean);
  if (!voci.length) return "";
  return `${nome} — ${voci.join("; ")}.`;
}

/**
 * Come dire al modello a cosa deve somigliare, secondo cosa gli stiamo
 * effettivamente allegando. La frase di chiusura cambia con la fonte: dire
 * «come nelle immagini di riferimento» quando non ce ne sono allegate insegna
 * al modello a immaginarsele.
 */
export function ancoraIdentita(fonte: "foto" | "frame" | "testo"): string {
  if (fonte === "foto") return "Keep the face exactly as in the attached reference photos: same bone structure, same nose, same eyes, same hairline.";
  if (fonte === "frame") return "Keep the person exactly as in the attached start frame: same face, same hair, same clothes.";
  // Qui NON si nominano le immagini di riferimento, nemmeno per dire che non
  // ci sono: nominarle insegna al modello a immaginarsele. La descrizione
  // scritta è l'unica identità, e si dice così.
  return "The written description above is the character's identity: reproduce it exactly, trait by trait, in every shot.";
}
