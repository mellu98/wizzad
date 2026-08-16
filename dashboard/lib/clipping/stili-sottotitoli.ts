// Gli stili di sottotitolo: il vestito delle parole.
//
// È la scelta che si vede di più in una clip verticale e quella che si fa
// per prima, quindi è un CATALOGO — dati puri, non CSS sparso nei componenti.
// Lo stesso oggetto veste tre posti: l'anteprima nella galleria, l'anteprima
// dal vivo sopra il video, e il pacchetto Remotion che renderizza davvero.
// Un colore che cambia in uno dei tre e non negli altri è il difetto che
// questa forma esiste per rendere impossibile.
//
// Tre cose che decidono se un sottotitolo funziona nel feed, e che qui sono
// campi invece che opinioni:
//
//   1. **il contrasto sul girato**, che non si sa mai cosa sarà: sotto ogni
//      parola serve o un contorno o un'ombra o una barra piena. Il testo
//      bianco liscio sparisce sul primo frame chiaro;
//   2. **l'evidenziazione della parola detta**: è ciò che tiene l'occhio. Chi
//      la fa col colore e chi con una barra dietro — sono due look diversi,
//      non due gusti;
//   3. **il maiuscolo**, che non è estetica: alza la densità percepita e
//      rende leggibile a schermo piccolo un testo che altrimenti va riletto.
//
// Solo dati e funzioni pure: attraversa il confine client/server.

export type StileSottotitolo = {
  id: string;
  nome: string;
  /** a cosa serve, in una riga: si sceglie per contenuto, non per gusto */
  quando: string;
  /** famiglia, per raggruppare la galleria */
  famiglia: "pulito" | "urlato" | "marcato" | "morbido";
  colore: string;
  /** il colore della parola che si sta pronunciando */
  evidenza: string;
  /** come si evidenzia: il colore del testo, o una barra dietro la parola */
  modoEvidenza: "colore" | "barra";
  maiuscolo: boolean;
  /** peso del font: 700 legge, 900 urla */
  peso: number;
  /** il contorno nero attorno alle lettere, in px (0 = niente) */
  contorno: number;
  /** l'ombra sotto il testo: la rete quando il contorno non basta */
  ombra: string | null;
  /** la barra piena dietro l'intera riga: il contrasto garantito */
  sfondo: string | null;
  /** spaziatura fra le lettere, in em */
  spaziatura: number;
};

export const STILI_SOTTOTITOLO: StileSottotitolo[] = [
  // ── Puliti: il testo non deve rubare la scena ──
  {
    id: "netto", nome: "Netto", famiglia: "pulito",
    quando: "Il default che non sbaglia: bianco con contorno, si legge su qualsiasi girato.",
    colore: "#FFFFFF", evidenza: "#7BE38B", modoEvidenza: "colore",
    maiuscolo: false, peso: 800, contorno: 6, ombra: "0 4px 16px rgba(0,0,0,.55)", sfondo: null, spaziatura: 0,
  },
  {
    id: "morbido", nome: "Morbido", famiglia: "morbido",
    quando: "Ombra al posto del contorno: più gentile, per parlato calmo e girato pulito.",
    colore: "#FFFFFF", evidenza: "#FFD76F", modoEvidenza: "colore",
    maiuscolo: false, peso: 700, contorno: 0, ombra: "0 6px 26px rgba(0,0,0,.75)", sfondo: null, spaziatura: 0,
  },
  {
    id: "barra", nome: "Barra piena", famiglia: "marcato",
    quando: "Contrasto garantito: la barra nera dietro la riga funziona anche sul girato più chiaro.",
    colore: "#FFFFFF", evidenza: "#7BE38B", modoEvidenza: "colore",
    maiuscolo: false, peso: 800, contorno: 0, ombra: null, sfondo: "rgba(0,0,0,.78)", spaziatura: 0,
  },
  // ── Urlati: la clip deve fermare lo scroll ──
  {
    id: "urlato", nome: "Urlato", famiglia: "urlato",
    quando: "Maiuscolo pesante con contorno spesso: il formato dei tagli di podcast che girano.",
    colore: "#FFFFFF", evidenza: "#FFE24A", modoEvidenza: "colore",
    maiuscolo: true, peso: 900, contorno: 9, ombra: "0 6px 22px rgba(0,0,0,.6)", sfondo: null, spaziatura: 0.01,
  },
  {
    id: "urlato_verde", nome: "Urlato verde", famiglia: "urlato",
    quando: "Come l'urlato, con l'evidenza verde: si distingue dal giallo che usano tutti.",
    colore: "#FFFFFF", evidenza: "#3BE07C", modoEvidenza: "colore",
    maiuscolo: true, peso: 900, contorno: 9, ombra: "0 6px 22px rgba(0,0,0,.6)", sfondo: null, spaziatura: 0.01,
  },
  {
    id: "evidenziato", nome: "Evidenziato", famiglia: "urlato",
    quando: "La parola detta ha una barra colorata dietro: l'occhio la trova senza cercarla.",
    colore: "#FFFFFF", evidenza: "#6C5CE7", modoEvidenza: "barra",
    maiuscolo: true, peso: 900, contorno: 5, ombra: null, sfondo: null, spaziatura: 0.01,
  },
  {
    id: "evidenziato_giallo", nome: "Evidenziato giallo", famiglia: "urlato",
    quando: "Barra gialla dietro la parola, testo nero sopra: il massimo contrasto possibile.",
    colore: "#FFFFFF", evidenza: "#FFD400", modoEvidenza: "barra",
    maiuscolo: true, peso: 900, contorno: 5, ombra: null, sfondo: null, spaziatura: 0.01,
  },
  // ── Marcati: identità forte ──
  {
    id: "rosso", nome: "Accento rosso", famiglia: "marcato",
    quando: "Per i beat di problema e urgenza: il rosso sulla parola chiave alza la tensione.",
    colore: "#FFFFFF", evidenza: "#FF4D4D", modoEvidenza: "colore",
    maiuscolo: true, peso: 900, contorno: 8, ombra: "0 5px 18px rgba(0,0,0,.6)", sfondo: null, spaziatura: 0.01,
  },
  {
    id: "ciano", nome: "Accento ciano", famiglia: "marcato",
    quando: "Freddo e tecnico: sta bene su girato di prodotto e schermate.",
    colore: "#FFFFFF", evidenza: "#3AD7FF", modoEvidenza: "colore",
    maiuscolo: true, peso: 800, contorno: 7, ombra: "0 5px 18px rgba(0,0,0,.6)", sfondo: null, spaziatura: 0.01,
  },
  {
    id: "brand", nome: "Viola brand", famiglia: "marcato",
    quando: "L'accento della casa: coerente con l'interfaccia e con le ads dello Studio.",
    colore: "#FFFFFF", evidenza: "#8B7CF6", modoEvidenza: "colore",
    maiuscolo: true, peso: 900, contorno: 8, ombra: "0 5px 18px rgba(0,0,0,.6)", sfondo: null, spaziatura: 0.01,
  },
  {
    id: "contorno_solo", nome: "Solo contorno", famiglia: "pulito",
    quando: "Nessuna ombra, contorno spesso: pulito e stabile anche su girato mosso.",
    colore: "#FFFFFF", evidenza: "#FFE24A", modoEvidenza: "colore",
    maiuscolo: false, peso: 800, contorno: 10, ombra: null, sfondo: null, spaziatura: 0,
  },
  {
    id: "minuscolo_barra", nome: "Minuscolo su barra", famiglia: "morbido",
    quando: "Minuscolo su barra scura: il più leggibile di tutti per parlato lungo e denso.",
    colore: "#F2F2F2", evidenza: "#7BE38B", modoEvidenza: "colore",
    maiuscolo: false, peso: 700, contorno: 0, ombra: null, sfondo: "rgba(12,12,16,.85)", spaziatura: 0,
  },
];

export const STILE_SOTTOTITOLO_DEFAULT = "netto";

export const stileSottotitoloById = (id: string | null | undefined): StileSottotitolo =>
  STILI_SOTTOTITOLO.find((s) => s.id === id) ?? STILI_SOTTOTITOLO[0];

/** Le famiglie, nell'ordine in cui conviene sfogliarle. */
export const FAMIGLIE_SOTTOTITOLO: { id: StileSottotitolo["famiglia"]; nome: string; sub: string }[] = [
  { id: "pulito", nome: "Puliti", sub: "il testo si legge e non ruba la scena" },
  { id: "urlato", nome: "Urlati", sub: "maiuscolo pesante: fermano lo scroll" },
  { id: "marcato", nome: "Marcati", sub: "un colore che identifica il canale" },
  { id: "morbido", nome: "Morbidi", sub: "per parlato calmo e girato pulito" },
];

/**
 * La configurazione completa di un montaggio.
 *
 * Vale per una clip tagliata da un long-form e — è il punto — varrà per
 * un'ad montata dallo Studio: sono lo stesso oggetto, «un video verticale
 * con sopra parole, un titolo e un marchio». Tenerli separati vorrebbe dire
 * due editor da mantenere allineati.
 */
export type Montaggio = {
  stile: string;
  /** una parola alla volta (karaoke secco) o righe intere */
  modo: "parola" | "righe";
  /** quante parole per riga in modo «righe» */
  perRiga: number;
  /** posizione verticale dei sottotitoli, % dall'alto */
  y: number;
  /** dimensione del testo, in % della larghezza del quadro */
  dimensione: number;
  titolo: string;
  /** per quanti secondi resta il titolo (0 = per tutta la clip) */
  titoloSecondi: number;
  titoloY: number;
  marchio: string;
  marchioPos: "alto-sx" | "alto-dx" | "basso-sx" | "basso-dx";
};

export const MONTAGGIO_DEFAULT: Montaggio = {
  stile: STILE_SOTTOTITOLO_DEFAULT,
  modo: "righe",
  perRiga: 4,
  y: 72,
  dimensione: 6.4,
  titolo: "",
  titoloSecondi: 3,
  titoloY: 8,
  marchio: "",
  marchioPos: "basso-dx",
};

/** Il montaggio salvato, completato coi valori del catalogo. */
export function montaggioDa(salvato: unknown): Montaggio {
  const s = (salvato ?? {}) as Partial<Montaggio>;
  const n = (v: unknown, def: number, min: number, max: number) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
  };
  return {
    stile: STILI_SOTTOTITOLO.some((x) => x.id === s.stile) ? s.stile! : MONTAGGIO_DEFAULT.stile,
    modo: s.modo === "parola" ? "parola" : "righe",
    perRiga: n(s.perRiga, MONTAGGIO_DEFAULT.perRiga, 1, 8),
    y: n(s.y, MONTAGGIO_DEFAULT.y, 5, 92),
    dimensione: n(s.dimensione, MONTAGGIO_DEFAULT.dimensione, 3, 12),
    titolo: String(s.titolo ?? "").slice(0, 200),
    titoloSecondi: n(s.titoloSecondi, MONTAGGIO_DEFAULT.titoloSecondi, 0, 60),
    titoloY: n(s.titoloY, MONTAGGIO_DEFAULT.titoloY, 2, 90),
    marchio: String(s.marchio ?? "").slice(0, 60),
    marchioPos: (["alto-sx", "alto-dx", "basso-sx", "basso-dx"] as const).includes(s.marchioPos as never)
      ? s.marchioPos! : MONTAGGIO_DEFAULT.marchioPos,
  };
}

/**
 * Il CSS di uno stile, costruito una volta e usato da tutti e tre i posti.
 * `perAnteprima` rimpicciolisce le misure che nel quadro vero sono in vw.
 */
export function cssSottotitolo(s: StileSottotitolo, dimensione: number, perAnteprima = false): Record<string, string> {
  const unita = perAnteprima ? "cqw" : "vw";
  const contorno = s.contorno
    ? `${(s.contorno / 100).toFixed(3)}${unita} ${(s.contorno / 100).toFixed(3)}${unita} 0 #000, -${(s.contorno / 100).toFixed(3)}${unita} ${(s.contorno / 100).toFixed(3)}${unita} 0 #000, ${(s.contorno / 100).toFixed(3)}${unita} -${(s.contorno / 100).toFixed(3)}${unita} 0 #000, -${(s.contorno / 100).toFixed(3)}${unita} -${(s.contorno / 100).toFixed(3)}${unita} 0 #000`
    : "";
  return {
    color: s.colore,
    fontWeight: String(s.peso),
    fontSize: `${dimensione}${unita}`,
    letterSpacing: `${s.spaziatura}em`,
    textTransform: s.maiuscolo ? "uppercase" : "none",
    lineHeight: "1.18",
    textShadow: [contorno, s.ombra ?? ""].filter(Boolean).join(", ") || "none",
  };
}
