// La navigazione dello Studio: UNA lista canonica, letta da quattro
// superfici diverse (StudioNav, StudioRail, e due punti di Sidebar).
//
// Stava scritta a mano in tutti e quattro i posti, e divergeva: Preset era
// raggiungibile solo dal rail — che il piano solo-Studio non monta mai, quindi
// per quel piano Preset semplicemente non esisteva — e Controllo mancava
// dalla barra in alto. Una voce nuova (o tolta) va decisa qui una volta sola;
// le quattro superfici cambiano solo COME la mostrano, mai QUALI voci
// esistono.
//
// Solo dati: nessuna query, nessun `"use client"`. Importabile da un server
// component (Sidebar via navPerPiano è client, ma il file resta puro) e da
// uno client senza differenze.

export type GruppoNav = "fare" | "formati" | "materiale" | "regole";

/**
 * Come si chiama ogni gruppo quando lo si mostra. Sono i titoli che una
 * persona legge per capire DOVE sta una cosa, e sono quattro perché
 * diciassette voci in fila non sono un indice: sono un muro.
 *
 * L'ordine è di frequenza, non di importanza: in cima quello che si apre
 * dieci volte al giorno, in fondo quello che si tocca una volta al mese.
 */
export const ETICHETTA_GRUPPO: Record<GruppoNav, string> = {
  fare: "STUDIO",
  formati: "ALTRI FORMATI",
  materiale: "MATERIALE",
  regole: "IMPOSTAZIONI",
};

export type VoceNav = {
  id: string;
  href: string;
  etichetta: string;
  /** Un solo carattere: usato dal rail e dalla sidebar. La barra in alto
   *  (StudioNav) mostra solo testo e non la legge. */
  icona: string;
  /** I tre gruppi del rail: dove si fanno le ads, chi recita e in che
   *  mondo, come si gira e quanto costa. */
  gruppo: GruppoNav;
  /** Attiva solo sul percorso esatto: serve a «Le tue ads» (/studio), che
   *  con il prefisso si accenderebbe sotto ogni pagina dello Studio —
   *  comprese quelle di un progetto, che non sono "Le tue ads". */
  esatta?: boolean;
  /** Compare nel rail compatto del piano completo: i posti dove si va
   *  dieci volte al giorno, non tutta la lista — o il rail torna a essere
   *  un menu e perde la ragione per cui esiste. */
  rail?: boolean;
  /** Compare nel sottoinsieme di Sidebar per il piano completo, PRIMA di
   *  entrare nello Studio (sotto la voce "Studio · A PARTE"): i link di
   *  servizio — materiale e regole — non il lavoro, che si fa dentro allo
   *  Studio cliccando "Studio". */
  teaser?: boolean;
  /** Modulo di piattaforma richiesto oltre a "studio", se diverso. Nessuna
   *  voce oggi ne ha bisogno — ogni pagina sta già sotto /studio, che
   *  richiede il modulo "studio" da solo — ma il campo resta dichiarato
   *  perché la prossima voce potrebbe averne bisogno davvero.
   */
  modulo?: "studio" | "clipping" | "numeri" | "hermes" | "commerce";
};

export const NAV_STUDIO: VoceNav[] = [
  // — STUDIO: il giro di tutti i giorni. Tre voci, non dieci: qui si torna
  //   dieci volte al giorno, e una lista lunga costringe a cercare ogni volta
  //   la stessa riga.
  { id: "ads", href: "/studio", etichetta: "Le tue ads", icona: "▤", gruppo: "fare", esatta: true, rail: true },
  // L'ingresso unico: le ricette. I percorsi guidati (podcast, autority,
  // voiceover, auto) stanno sotto /studio/nuovo/… e accendono questa voce.
  { id: "nuovo", href: "/studio/nuovo", etichetta: "Nuova ad", icona: "＋", gruppo: "fare", rail: true },
  { id: "framework", href: "/studio/framework", etichetta: "Framework", icona: "✎", gruppo: "formati" },
  { id: "statiche", href: "/studio/statiche", etichetta: "Statiche", icona: "▦", gruppo: "formati", rail: true },
  { id: "libreria", href: "/studio/libreria", etichetta: "Libreria", icona: "▣", gruppo: "materiale", rail: true },
  { id: "native", href: "/studio/native", etichetta: "Native", icona: "❖", gruppo: "formati" },
  { id: "doppia", href: "/studio/doppia", etichetta: "Doppia", icona: "⇄", gruppo: "formati" },
  { id: "assistente", href: "/studio/assistente", etichetta: "Assistente", icona: "✧", gruppo: "fare", rail: true },
  { id: "strumenti", href: "/studio/strumenti", etichetta: "Strumenti", icona: "⚒", gruppo: "materiale" },
  { id: "brandtracker", href: "/studio/brandtracker", etichetta: "Brandtracker", icona: "◉", gruppo: "materiale" },
  // — MATERIALE: quello con cui si fa un'ad. Non è «dove si lavora»: è il
  //   magazzino da cui il lavoro pesca.
  { id: "avatar", href: "/studio/avatar", etichetta: "Avatar", icona: "◐", gruppo: "materiale", rail: true, teaser: true },
  { id: "genera", href: "/studio/genera", etichetta: "Genera", icona: "✦", gruppo: "formati", rail: true },
  { id: "voce", href: "/studio/voce", etichetta: "La tua voce", icona: "♪", gruppo: "materiale", teaser: true },
  // — regole: come si gira qui, e quanto costa —
  { id: "preset", href: "/studio/preset", etichetta: "Come si gira qui", icona: "◎", gruppo: "regole", rail: true, teaser: true },
  { id: "controllo", href: "/studio/controllo", etichetta: "Controllo", icona: "✓", gruppo: "regole", rail: true, teaser: true },
  { id: "motori", href: "/studio/motori", etichetta: "Motori e budget", icona: "⚙", gruppo: "regole", rail: true, teaser: true },
  { id: "mcp", href: "/studio/collegamenti", etichetta: "Claude via MCP", icona: "✳", gruppo: "regole", teaser: true },
  // Discovery NON è qui di proposito: è un placeholder «A BREVE», non una
  // voce di lavoro. Resta raggiungibile per URL (/studio/discovery), non in
  // navigazione — mostrarla in menu promette una stanza che non c'è ancora.
];

export const GRUPPI_NAV: GruppoNav[] = ["fare", "formati", "materiale", "regole"];

/** L'href è "dentro" quando il pathname lo eguaglia, o ne è un discendente —
 *  salvo le voci `esatta`, che si accendono solo sul percorso esatto. */
export function voceNavAttiva(voce: VoceNav, pathname: string): boolean {
  if (voce.esatta) return pathname === voce.href;
  return pathname === voce.href || pathname.startsWith(voce.href + "/");
}
