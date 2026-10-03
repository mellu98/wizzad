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

export type GruppoNav = "lavoro" | "materiale" | "crea" | "strumenti" | "studia" | "regole";

/**
 * Come si chiama ogni gruppo quando lo si mostra. Sono i titoli che una
 * persona legge per capire DOVE sta una cosa, e sono quattro perché
 * diciassette voci in fila non sono un indice: sono un muro.
 *
 * L'ordine è di frequenza, non di importanza: in cima quello che si apre
 * dieci volte al giorno, in fondo quello che si tocca una volta al mese.
 *
 * wizzadd.ai sta in piedi su una libreria: ogni ad si costruisce col girato
 * che c'è, e quello che manca si genera. Per questo LIBRERIA viene subito
 * dopo il lavoro di ogni giorno e prima di CREA — era «il tuo materiale»,
 * in fondo, come un ripostiglio; è il magazzino da cui pesca tutto il resto.
 * BOOST AI sono le funzioni che migliorano un pezzo che esiste già (riadatta,
 * trascrivi, voce, pulizia); STUDIA è guardare le ads degli altri.
 */
export const ETICHETTA_GRUPPO: Record<GruppoNav, string> = {
  lavoro: "OGNI GIORNO",
  materiale: "LIBRERIA",
  crea: "CREA",
  strumenti: "BOOST AI",
  studia: "STUDIA",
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
  /**
   * Cosa ci fai, in poche parole, sotto il nome.
   *
   * Serve dove il nome NON basta, ed è quasi sempre: «Doppia», «Native»,
   * «Framework», «Genera» dicono qualcosa a chi ha costruito il prodotto e
   * niente a chi lo apre. Una nav in cui bisogna entrare in una stanza per
   * sapere cos'è non è una nav: è un corridoio di porte chiuse.
   *
   * Sta qui e non nella sidebar perché la leggono tutte le superfici: se la
   * riga vive in un componente, il rail e la barra in alto restano col nome
   * criptico e la spiegazione la vede solo chi ha la sidebar aperta.
   */
  nota?: string;
};

export const NAV_STUDIO: VoceNav[] = [
  // — OGNI GIORNO: il giro che si apre dieci volte al giorno. Tre voci, non
  //   dieci: in una lista lunga si rilegge ogni riga per trovare la stessa.
  // L'ingresso per ESITO: dieci ads che un e-commerce fa davvero, e per
  // ognuna cosa serve e se si può partire adesso. Sta in cima perché è la
  // domanda con cui si entra — «cosa voglio fare?» — non il nome di un
  // reparto.
  { id: "crea", href: "/studio/crea", etichetta: "Cosa vuoi fare", icona: "◇", gruppo: "lavoro", rail: true,
    nota: "dieci ads: scegli il risultato" },
  { id: "ads", href: "/studio", etichetta: "Le tue ads", icona: "▤", gruppo: "lavoro", esatta: true, rail: true,
    nota: "tutto quello che hai prodotto" },
  // L'ingresso unico: le ricette. I percorsi guidati (podcast, autority,
  // voiceover, auto) stanno sotto /studio/nuovo/… e accendono questa voce.
  { id: "nuovo", href: "/studio/nuovo", etichetta: "Nuova ad", icona: "＋", gruppo: "lavoro", rail: true,
    nota: "dai una ricetta alla prima scena" },
  { id: "assistente", href: "/studio/assistente", etichetta: "Assistente", icona: "✧", gruppo: "lavoro", rail: true,
    nota: "chiedi, e lo fa" },

  // — LIBRERIA: il magazzino da cui il lavoro pesca. Si carica tutto, si
  //   classifica da solo e si ordina in cartelle per uso: è anche il
  //   pacchetto che si consegna a chi compra il brand.
  { id: "libreria", href: "/studio/libreria", etichetta: "Libreria", icona: "▣", gruppo: "materiale", rail: true,
    nota: "tutto il girato, in cartelle da solo" },
  { id: "avatar", href: "/studio/avatar", etichetta: "Avatar", icona: "◐", gruppo: "materiale", rail: true, teaser: true,
    nota: "chi recita nelle tue ads" },
  { id: "voce", href: "/studio/voce", etichetta: "La tua voce", icona: "♪", gruppo: "materiale", teaser: true,
    nota: "come suona il brand" },

  // — CREA: le altre cose che si possono produrre. Il nome da solo non basta
  //   quasi mai, quindi ognuna dice cosa consegna.
  { id: "statiche", href: "/studio/statiche", etichetta: "Statiche", icona: "▦", gruppo: "crea", rail: true,
    nota: "immagini col testo dentro, in blocco" },
  { id: "native", href: "/studio/native", etichetta: "Native", icona: "❖", gruppo: "crea",
    nota: "una foto e una lettera che vende" },
  { id: "doppia", href: "/studio/doppia", etichetta: "Traduci un'ad", icona: "⇄", gruppo: "crea",
    nota: "stesso video, un'altra lingua" },
  { id: "framework", href: "/studio/framework", etichetta: "Framework", icona: "✎", gruppo: "crea",
    nota: "la struttura di vendita, e il copy" },
  { id: "genera", href: "/studio/genera", etichetta: "Genera", icona: "✦", gruppo: "crea", rail: true,
    nota: "un'immagine sola, prompt libero" },

  // — BOOST AI (gruppo `strumenti`): una funzione alla volta, senza aprire un progetto. Stavano
  //   dentro IMPOSTAZIONI, cioè nel posto dove nessuno cerca una cosa da
  //   fare, e dentro una pagina a schede, cioè dietro un secondo clic. Ora
  //   ognuno ha la sua pagina; l'indice li mostra tutti e sette.
  { id: "strumenti", href: "/studio/strumenti", etichetta: "Tutti gli strumenti", icona: "⚒", gruppo: "strumenti", esatta: true, rail: true,
    nota: "una funzione alla volta, senza progetto" },
  { id: "riadatta", href: "/studio/strumenti/riadatta", etichetta: "Riadatta un testo", icona: "⇆", gruppo: "strumenti",
    nota: "un copy altrui diventa il tuo copione" },
  { id: "trascrivi", href: "/studio/strumenti/trascrivi", etichetta: "Trascrivi", icona: "✎", gruppo: "strumenti",
    nota: "da video o link a testo, SRT e VTT" },
  { id: "voce-testo", href: "/studio/strumenti/voce", etichetta: "Voce da testo", icona: "♫", gruppo: "strumenti",
    nota: "un testo letto con la voce del brand" },
  { id: "effetti", href: "/studio/strumenti/effetti", etichetta: "Effetti sonori", icona: "✺", gruppo: "strumenti",
    nota: "un suono da una descrizione" },
  { id: "isola", href: "/studio/strumenti/isola", etichetta: "Pulisci l'audio", icona: "◌", gruppo: "strumenti",
    nota: "via rumore e musica: resta la voce" },


  // — STUDIA: le ads degli altri. Non è materiale tuo — un video di un
  //   concorrente non entra nella libreria del girato — è il posto da cui
  //   escono gli angoli.
  { id: "brandtracker", href: "/studio/brandtracker", etichetta: "Brandtracker", icona: "◉", gruppo: "studia", rail: true,
    nota: "le ads degli altri che studi" },

  // — IMPOSTAZIONI: si toccano una volta al mese, e stanno dietro una voce
  //   che si apre. Tenerle aperte significa cinque righe che ogni giorno
  //   stanno fra te e quello che cerchi.
  { id: "preset", href: "/studio/preset", etichetta: "Come si gira qui", icona: "◎", gruppo: "regole", teaser: true,
    nota: "le scelte che valgono per ogni ad" },
  { id: "controllo", href: "/studio/controllo", etichetta: "Controllo", icona: "✓", gruppo: "regole", rail: true, teaser: true,
    nota: "cosa non torna, prima di pubblicare" },
  { id: "motori", href: "/studio/motori", etichetta: "Motori e budget", icona: "⚙", gruppo: "regole", rail: true, teaser: true,
    nota: "chi genera, e quanto stai spendendo" },
  { id: "mcp", href: "/studio/collegamenti", etichetta: "Claude via MCP", icona: "✳", gruppo: "regole", teaser: true,
    nota: "usa wizzadd.ai da Claude Desktop" },
  // Discovery NON è qui di proposito: è un placeholder «A BREVE», non una
  // voce di lavoro. Resta raggiungibile per URL (/studio/discovery), non in
  // navigazione — mostrarla in menu promette una stanza che non c'è ancora.
];

export const GRUPPI_NAV: GruppoNav[] = ["lavoro", "materiale", "crea", "strumenti", "studia", "regole"];

/** L'href è "dentro" quando il pathname lo eguaglia, o ne è un discendente —
 *  salvo le voci `esatta`, che si accendono solo sul percorso esatto. */
export function voceNavAttiva(voce: VoceNav, pathname: string): boolean {
  if (voce.esatta) return pathname === voce.href;
  return pathname === voce.href || pathname.startsWith(voce.href + "/");
}
