// I formati, nell'ordine deciso con Lorenzo. Regola 5: un formato alla volta,
// finché non esce bene. Per ora il motore fa solo «Persona che parla»: gli
// altri si vedono, con la loro ricetta, ma non si avviano.

import { euroAd, RIPRESA_PERSONA, VOCI_OMNI, type Ripresa } from "./ripresa";

export type Ricetta = { chi: string; dove: string; durata: string; pro: string; contro: string };

/** Una scelta del passo 4: vale per tutta l'ad. */
export type Controllo = { id: string; etichetta: string; opzioni: string[] };

export type Formato = {
  id: string;
  nome: string;
  testo: string;
  ricetta: Ricetta;
  varianti: string[];
  controlli: Controllo[];
  /** Il motore lo sa già fare. */
  attivo: boolean;
  /** Il costo misurato su un'ad vera, in euro. null se non c'è ancora una misura. */
  costoMisurato: number | null;
  /** Fra quanti secondi deve stare l'ad intera. */
  secondi: { min: number; max: number };
  /** La ripresa unica di Omni: prima parte più allungamento. null se il formato va a scene. */
  ripresa: Ripresa | null;
};

const PERSONA: Controllo[] = [
  { id: "volto", etichetta: "Volto", opzioni: ["Un avatar"] },
  { id: "voce", etichetta: "Voce", opzioni: VOCI_OMNI },
  { id: "vestito", etichetta: "Vestito", opzioni: ["Camicia scura", "Polo blu", "Felpa grigia"] },
  { id: "luogo", etichetta: "Luogo", opzioni: ["Ufficio, scrivania", "Ufficio, lavagna", "Casa, cucina"] },
  { id: "inquadratura", etichetta: "Inquadratura", opzioni: ["Mezzo busto", "Primo piano"] },
];
const SENZA_VOCE = PERSONA.filter((c) => c.id !== "voce");

// Chi parla nel copy: volto e voce devono essere dello stesso sesso. La guida lo
// preimposta leggendo il copy, e avvisa se si sceglie l'altro (genere.ts).
const CHI_PARLA: Controllo = { id: "genere", etichetta: "Chi parla", opzioni: ["Uomo", "Donna"] };

const f = (id: string, nome: string, testo: string, ricetta: Ricetta, varianti: string[], secondi: [number, number], extra: Partial<Formato> = {}): Formato => ({
  id, nome, testo, ricetta, varianti, controlli: SENZA_VOCE, attivo: false, costoMisurato: null, secondi: { min: secondi[0], max: secondi[1] }, ripresa: null, ...extra,
});

export const FORMATI: Formato[] = [
  f("persona-che-parla", "Persona che parla", "Una persona in camera, come un selfie. Una ripresa unica, senza stacchi.",
    { chi: "Una persona sola, sempre la stessa", dove: "Lo stesso posto in tutta l'ad", durata: "20–25 secondi: una ripresa da 15 più un allungamento da 10", pro: "Costa poco e sembra vero", contro: "Regge solo con un gancio forte" },
    ["Ripresa unica"], [12, 25], { attivo: true, costoMisurato: euroAd(RIPRESA_PERSONA), ripresa: RIPRESA_PERSONA, controlli: PERSONA }),
  f("ugc-realistico", "UGC realistico", "Una persona mostra e racconta, in italiano.",
    { chi: "Una persona qualunque", dove: "Casa sua o la sua macchina, sempre lo stesso posto", durata: "15–30 secondi", pro: "Sembra un video vero, non un'ad", contro: "Se sembra finto, non regge" },
    ["In cucina", "In macchina", "Apro il pacco"], [15, 30], { controlli: [CHI_PARLA, ...SENZA_VOCE] }),
  f("storia-in-plastilina", "Storia in plastilina", "Un personaggio, un problema, due strade.",
    { chi: "Uno o due personaggi in plastilina", dove: "Ognuno nel suo set, uguale in ogni scena", durata: "40–70 secondi", pro: "Si guarda come una storia", contro: "Ogni scena è da generare" },
    ["Voce fuori campo", "Parla il personaggio"], [40, 70]),
  f("broll-voce", "B-roll + voce", "Le tue clip sotto, la voce sopra.",
    { chi: "Nessuno in camera: la voce sopra", dove: "Le clip del tuo girato", durata: "15–40 secondi", pro: "Quasi gratis se hai il girato", contro: "Serve girato buono" },
    ["Un angolo", "Tre angoli a confronto"], [15, 40], { controlli: [CHI_PARLA, ...SENZA_VOCE] }),
  f("omino-in-basso", "Omino in basso", "Piccolo in basso a destra, la storia dietro.",
    { chi: "Un omino piccolo", dove: "Sempre nello stesso angolo, in basso", durata: "20–40 secondi", pro: "Le immagini raccontano, lui commenta", contro: "Servono tante immagini" },
    ["Con le scritte", "Senza scritte"], [20, 40]),
  f("oggetto-che-parla", "Oggetto che parla", "Il prodotto prende vita e parla.",
    { chi: "Un oggetto con occhi e bocca", dove: "Il suo posto, dove sta di solito", durata: "15–30 secondi", pro: "Ferma lo scorrimento", contro: "Regge solo se è ironico" },
    ["Il prodotto", "Un oggetto di casa"], [15, 30]),
  f("podcast", "Podcast", "Una voce fa la domanda del cliente, l'altro risponde.",
    { chi: "Due: chi chiede e chi risponde", dove: "Studio podcast: chi chiede a sinistra, chi risponde a destra", durata: "30–60 secondi", pro: "Sembra un pezzo di podcast vero", contro: "Due volti da tenere uguali in ogni scena" },
    ["Uno in campo", "Due in campo"], [30, 60]),
  f("vsl", "VSL", "2–5 minuti, a blocchi.",
    { chi: "Una persona, a lungo", dove: "Lo stesso posto per tutto il video", durata: "2–5 minuti", pro: "Spiega tutto e porta alla call", contro: "Per le ads va tagliata a pezzi" },
    ["Con presentatore", "Solo voce e B-roll"], [120, 300]),
  f("davanti-allo-schermo", "Davanti allo schermo", "Spiega sopra una pagina o un video.",
    { chi: "Una persona, davanti allo schermo", dove: "Di lato allo schermo, in tutte le scene", durata: "30–45 secondi", pro: "Fa vedere le prove", contro: "Lo schermo deve leggersi bene" },
    ["Grande", "Piccolo in basso"], [30, 45]),
  f("lavagna", "Lavagna", "Disegna il metodo mentre parla.",
    { chi: "Una persona, o una mano che disegna", dove: "Alla lavagna, sempre la stessa", durata: "30–50 secondi", pro: "Un metodo si capisce al volo", contro: "Lenta se il copy è lungo" },
    ["Persona", "Una mano che disegna"], [30, 50]),
  f("noi-contro-loro", "Noi contro loro", "Due colonne: il nostro modo e il loro.",
    { chi: "Due: noi e loro", dove: "Schermo diviso: noi a destra, loro a sinistra", durata: "20–35 secondi", pro: "Il confronto si capisce subito", contro: "Non deve sembrare un attacco" },
    ["Due persone", "Prima e dopo"], [20, 35]),
  f("cartone-a-episodi", "Cartone a episodi", "Sempre lo stesso personaggio, una puntata.",
    { chi: "Gli stessi personaggi in ogni puntata", dove: "Lo stesso posto in tutte le puntate", durata: "30–60 secondi", pro: "Si segue a puntate", contro: "Prima si creano i personaggi" },
    ["Comico", "Drammatico"], [30, 60]),
];

export const formato = (id: string | null | undefined): Formato =>
  FORMATI.find((x) => x.id === id) ?? FORMATI[0];
