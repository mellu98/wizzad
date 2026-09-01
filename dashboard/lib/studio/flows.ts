// I flow che hanno già venduto.
//
// Fonte: "The VSL Flow Show Bible" di Peter Kell — 31 campagne scomposte
// sezione per sezione. Non sono template estetici: sono l'ordine in cui le
// informazioni devono arrivare perché qualcuno compri.
//
// La struttura ha due livelli, e la separazione è il punto:
//
//   SEZIONI — un catalogo di mattoni, ognuno con il suo OBIETTIVO (cosa deve
//   ottenere) e la sua REGOLA (come si scrive). Scritti una volta sola, perché
//   "prova sociale" fa lo stesso lavoro in tutti i flow.
//
//   FLOW — l'ordine dei mattoni. Un flow è solo una sequenza di id.
//
// Così l'AI che scrive una scena non riceve "scrivi qualcosa per la scena 4":
// riceve il compito preciso di quella posizione nella vendita.
//
// Solo dati: questo file attraversa il confine client/server.

export type Sezione = {
  id: string;
  label: string;
  /** cosa deve ottenere questa sezione: il criterio con cui si giudica */
  obiettivo: string;
  /** come si scrive: la regola operativa che riceve l'AI */
  regola: string;
  /** il concetto chiave: cosa questa sezione fa capire, in una riga */
  concetto: string;
  /** che clip conviene girare qui */
  clip: string;
  /** secondi consigliati (PER BATTUTA, quando le battute sono più di una) */
  durata: number;
  /**
   * Quante battute servono a questa sezione per fare il suo lavoro (default 1).
   *
   * Le sezioni che PORTANO L'ARGOMENTO — il meccanismo, la storia, le
   * confessioni — non si spiegano in una frase: una battuta sola produce il
   * riassunto del compito, non il compito svolto. Applicando un flow, una
   * sezione da N battute diventa N scene in fila, ognuna col suo pezzo.
   */
  scene?: number;
  /**
   * La scaletta delle battute quando sono più di una: il compito di OGNUNA.
   * È quello che l'AI riceve al posto di «continua» — la profondità non è
   * lunghezza, è sapere cosa deve ottenere ogni pezzo.
   */
  arco?: string[];
};

export const SEZIONI: Sezione[] = [
  // ── Aperture ────────────────────────────────────────────────────────────
  {
    id: "hook_curiosita", label: "Hook di curiosità", durata: 5,
    obiettivo: "Aprire un loop che si chiude solo continuando a guardare.",
    regola: "Una domanda o un'affermazione che crea un buco nella testa. Niente marca, niente prodotto, niente saluti. Massimo una frase.",
    concetto: "Il buco di informazione: sai qualcosa che loro vogliono sapere.",
    clip: "Primo piano del volto che parla al telefono, niente prodotto in campo.",
  },
  {
    id: "hook_domanda", label: "Hook: grande domanda", durata: 5,
    obiettivo: "Far rispondere mentalmente «sì, e allora?» e restare.",
    regola: "Una domanda diretta sul problema di chi guarda, formulata come se la stesse già pensando. Seconda persona.",
    concetto: "La domanda che il pubblico si e' gia' fatto stanotte.",
    clip: "Selfie frontale, sguardo in camera, sfondo di casa.",
  },
  {
    id: "hook_beneficio", label: "Hook: grande beneficio", durata: 5,
    obiettivo: "Promettere il risultato prima di qualunque spiegazione.",
    regola: "Il beneficio più grande, dichiarato in una frase concreta e misurabile. Nessun claim medico.",
    concetto: "Il risultato prima della spiegazione.",
    clip: "Volto + testo grande a schermo col beneficio.",
  },
  {
    id: "hook_promessa_tempo", label: "Hook: beneficio + tempo", durata: 5,
    obiettivo: "Rendere la promessa credibile ancorandola a un tempo preciso.",
    regola: "Beneficio + entro quanto. Il tempo dev'essere onesto e verificabile: «dalla prima notte» vale più di «subito».",
    concetto: "Il risultato ancorato a un tempo verificabile.",
    clip: "Volto che parla, con l'unita' di tempo scritta a schermo.",
  },
  {
    id: "hook_problema", label: "Hook: problema riconoscibile", durata: 5,
    obiettivo: "Farsi riconoscere: «sta parlando di me».",
    regola: "La scena esatta del problema, non la sua etichetta. Un dettaglio quotidiano che solo chi ce l'ha riconosce.",
    concetto: "La scena esatta che solo chi ce l'ha riconosce.",
    clip: "La scena del problema girata dal vero: camera da letto, notte, luce bassa.",
  },
  {
    id: "hook_smetti", label: "Hook: «smetti di farlo»", durata: 5,
    obiettivo: "Interrompere un'abitudine che il pubblico ha già.",
    regola: "«Smetti di [cosa fanno adesso] per [beneficio che cercano]». Diretto, quasi maleducato.",
    concetto: "L'ordine di fermarsi: interrompe l'abitudine.",
    clip: "Volto molto vicino, tono diretto, quasi maleducato.",
  },
  {
    id: "hook_dimostrazione", label: "Hook: dimostrazione", durata: 5,
    obiettivo: "Mostrare l'effetto prima di spiegarlo.",
    regola: "Nessuna spiegazione: si vede il prodotto fare la cosa. Il parlato commenta ciò che si vede, non lo anticipa.",
    concetto: "Vedere batte spiegare.",
    clip: "Macro del prodotto in azione, nessun volto, zero testo.",
  },
  {
    id: "hook_testimonianza", label: "Hook: testimonianza", durata: 6,
    obiettivo: "Far dire il risultato a qualcuno che non vende.",
    regola: "Frase di un cliente reale, con dettaglio specifico. Vietato inventare testimonianze: se non ce ne sono, usa un altro hook.",
    concetto: "Lo dice chi non guadagna dal dirlo.",
    clip: "Persona diversa dall'avatar principale, ambiente domestico.",
  },
  {
    id: "hook_paradosso", label: "Hook: paradosso", durata: 5,
    obiettivo: "Rompere una convinzione data per scontata.",
    regola: "Un'affermazione che contraddice il senso comune del settore, e che poi si dimostra davvero.",
    concetto: "Cio' che credono e' falso.",
    clip: "Volto in camera, pausa dopo la frase.",
  },
  {
    id: "hook_scoperta", label: "Hook: nuova scoperta", durata: 5,
    obiettivo: "Presentare qualcosa come recente e non ancora noto.",
    regola: "«Una nuova scoperta / un nuovo metodo». Va detto cosa cambia rispetto a prima, non solo che è nuovo.",
    concetto: "E' nuovo, e cambia le carte.",
    clip: "Dettaglio del prodotto illuminato come una novita'.",
  },
  {
    id: "hook_urgenza", label: "Hook: messaggio urgente", durata: 5,
    obiettivo: "Fermare lo scroll con un'informazione che sembra non poter aspettare.",
    regola: "Tono di avviso, non di vendita. L'urgenza dev'essere dell'informazione, non dello sconto.",
    concetto: "Un avviso, non una vendita.",
    clip: "Volto serio, inquadratura stretta, luce naturale.",
  },
  {
    id: "hook_incubo", label: "Hook: incubo + curiosità", durata: 6,
    obiettivo: "Aprire con la scena peggiore, per far cercare la via d'uscita.",
    regola: "Il momento peggiore del problema, raccontato in prima persona e senza esagerare.",
    concetto: "Il fondo del problema, in prima persona.",
    clip: "Notte, camera buia, camera fissa.",
  },
  {
    id: "hook_vs_competizione", label: "Hook: promessa contro la concorrenza", durata: 6,
    obiettivo: "Posizionarsi contro ciò che il pubblico ha già provato.",
    regola: "Grande promessa messa a confronto con la soluzione più comune. Nomina la categoria, mai il concorrente.",
    concetto: "Contro cio' che hanno gia' provato.",
    clip: "Confronto fianco a fianco fra la categoria alternativa e il prodotto.",
  },
  {
    id: "hook_immagina", label: "Hook: immagina…", durata: 6,
    obiettivo: "Far vivere il dopo prima di parlare del prodotto.",
    regola: "«Immagina…» seguito da una scena concreta di vita quotidiana risolta. Presente, seconda persona.",
    concetto: "Vivere il dopo prima del prodotto.",
    clip: "Scena di vita risolta: mattina, riposati, luce calda.",
  },
  {
    id: "hook_identita", label: "Hook: curiosità + identità", durata: 5,
    obiettivo: "Chiamare per nome chi deve ascoltare.",
    regola: "Nomina l'identità del pubblico («se dormi con qualcuno che russa…») e aggiungi un elemento di curiosità.",
    concetto: "Chiamare per nome chi deve ascoltare.",
    clip: "Volto in camera, con il profilo scritto a schermo.",
  },

  // ── Problema ────────────────────────────────────────────────────────────
  {
    id: "problema", label: "Il problema", durata: 8,
    scene: 2,
    arco: [
      "La scena del problema come la vive lui: riconoscibile al primo secondo, senza nominare il prodotto.",
      "Il costo quotidiano: cosa gli toglie ogni giorno, in concreto — sonno, energie, serenità.",
    ],
    obiettivo: "Nominare il problema in modo che sembri più grave di come lo si vive.",
    regola: "Descrivi il problema con una scena, non con un aggettivo. Niente statistiche inventate.",
    concetto: "Il problema come scena, non come etichetta.",
    clip: "B-roll del problema vissuto, senza volto che parla.",
  },
  {
    id: "peggiora", label: "Come lo stai peggiorando", durata: 8,
    obiettivo: "Mostrare che il rimedio attuale è parte del problema.",
    regola: "Prendi ciò che il pubblico fa già per rimediare e spiega perché aggrava. Senza colpevolizzare.",
    concetto: "Il rimedio attuale e' parte del problema.",
    clip: "Mostra il rimedio sbagliato in uso, poi il risultato.",
  },
  {
    id: "conseguenze", label: "E causa problemi peggiori", durata: 8,
    obiettivo: "Alzare la posta: il problema non resta dov'è.",
    regola: "Elenca 2–3 conseguenze concrete e credibili. Vietato ogni claim medico o di malattia.",
    concetto: "Il problema non resta dov'e'.",
    clip: "Sequenza rapida di 2-3 conseguenze quotidiane.",
  },
  {
    id: "pain_points", label: "Punti dolenti riconoscibili", durata: 8,
    scene: 2,
    arco: [
      "I primi due fastidi, nominati con le parole del cliente.",
      "Il terzo fastidio, quello che non confessa a nessuno: è quello che fa annuire.",
    ],
    obiettivo: "Accumulare riconoscimento fino al «sono io».",
    regola: "Tre situazioni quotidiane specifiche, in fila, sempre in seconda persona.",
    concetto: "Accumulare riconoscimento fino al 'sono io'.",
    clip: "Tre micro-scene in fila, taglio secco fra una e l'altra.",
  },
  {
    id: "meccanismo_problema", label: "La causa vera", durata: 10,
    scene: 3,
    arco: [
      "La causa VERA, nominata: non il sintomo che tutti conoscono.",
      "La catena causa→sintomo, visualizzabile: cosa succede dentro, passo per passo.",
      "La conclusione che libera: finché la causa resta lì, niente di ciò che hai provato poteva funzionare.",
    ],
    obiettivo: "Spostare la colpa dalla persona a un meccanismo.",
    regola: "Spiega la causa radice in modo semplice e visivo. Deve dare sollievo: «non è colpa tua».",
    concetto: "Non e' colpa tua: e' un meccanismo.",
    clip: "Animazione o scheletro/x-ray che mostra cosa succede dentro.",
  },
  {
    id: "perche_altri_falliscono", label: "Perché le altre soluzioni falliscono", durata: 9,
    scene: 2,
    arco: [
      "Le soluzioni già provate, elencate con rispetto: chi guarda le ha comprate davvero.",
      "Il limite tecnico comune: attaccano il sintomo, la causa resta intatta.",
    ],
    obiettivo: "Bruciare le alternative prima di presentare la propria.",
    regola: "Spiega perché ciò che hanno già provato non poteva funzionare, collegandolo alla causa vera.",
    concetto: "Le alternative non potevano funzionare.",
    clip: "I prodotti alternativi mostrati e scartati uno a uno.",
  },

  // ── Autorità e storia ───────────────────────────────────────────────────
  {
    id: "autorita", label: "L'autorità", durata: 8,
    obiettivo: "Dare una fonte credibile a ciò che si dirà.",
    regola: "Presenta chi parla e perché è credibile, in una frase. Solo credenziali vere.",
    concetto: "Chi parla, e perche' gli si crede.",
    clip: "Mezzobusto in ambiente professionale: studio, camice, microfono.",
  },
  {
    id: "autorita_incubo", label: "L'incubo dell'autorità", durata: 9,
    scene: 2,
    arco: [
      "Chi è l'autorità e l'incubo professionale che ha vissuto.",
      "Cosa quell'incubo gli ha fatto capire che gli altri non vedono.",
    ],
    obiettivo: "Rendere umano l'esperto: aveva lo stesso problema.",
    regola: "La storia personale in prima persona, dal punto più basso.",
    concetto: "L'esperto aveva lo stesso problema.",
    clip: "Stesso esperto, ma in casa: registro personale.",
  },
  {
    id: "viaggio", label: "Il viaggio per trovare la risposta", durata: 9,
    scene: 2,
    arco: [
      "I tentativi falliti, in prima persona: la frustrazione che chi guarda riconosce.",
      "Il punto di svolta del percorso: dove la ricerca cambia direzione.",
    ],
    obiettivo: "Far percepire fatica: la soluzione è costata qualcosa.",
    regola: "Cosa ha provato, cosa ha fallito, dove ha cercato. Tre passaggi al massimo.",
    concetto: "La soluzione e' costata fatica.",
    clip: "Sequenza di ricerca: libri, laboratorio, tentativi falliti.",
  },
  {
    id: "un_caso", label: "Finché ha incontrato una persona", durata: 8,
    obiettivo: "Concentrare la storia su un singolo caso in cui identificarsi.",
    regola: "Una persona sola, con gli stessi sintomi di chi guarda. Dettagli concreti.",
    concetto: "Una persona sola in cui identificarsi.",
    clip: "Ritratto di quella persona, dettagli concreti in campo.",
  },
  {
    id: "scoperta", label: "La scoperta", durata: 9,
    scene: 2,
    arco: [
      "Il momento della scoperta, raccontato come una scena: dove, quando, cosa.",
      "Cosa rende la scoperta DIVERSA da tutto il resto: la prima volta che qualcosa ha senso.",
    ],
    obiettivo: "Il momento in cui si capisce cosa funziona.",
    regola: "Il punto di svolta, raccontato come una rivelazione semplice.",
    concetto: "Il momento in cui si capisce.",
    clip: "Push-in lento sul dettaglio che rivela il meccanismo.",
  },
  {
    id: "cospirazione", label: "Perché non te l'hanno detto", durata: 9,
    scene: 2,
    arco: [
      "Chi aveva interesse a non dirtelo, senza fare nomi: il sistema, non un colpevole.",
      "Perché adesso si può sapere: cosa è cambiato.",
    ],
    obiettivo: "Spiegare perché una cosa così utile non è già nota.",
    regola: "Interesse economico di chi guadagna dal problema. Resta sui fatti verificabili: mai accuse a soggetti nominati.",
    concetto: "Chi guadagna dal tuo problema.",
    clip: "Grafica seria: documenti, grafici, niente volto.",
  },
  {
    id: "studi", label: "Studi e prove", durata: 8,
    scene: 2,
    arco: [
      "Lo studio o il dato, citato semplice: chi, dove, cosa ha misurato.",
      "Cosa significa per chi guarda: il numero tradotto in vita quotidiana.",
    ],
    obiettivo: "Sostenere il meccanismo con qualcosa di controllabile.",
    regola: "Cita solo studi reali e verificabili, con fonte. Se non ne hai, taglia la sezione: una fonte inventata uccide la campagna.",
    concetto: "Qualcosa che si puo' controllare.",
    clip: "Schermata dello studio reale, con fonte leggibile.",
  },
  {
    id: "media", label: "Ne hanno parlato qui", durata: 6,
    obiettivo: "Prestito di credibilità da testate note.",
    regola: "Solo testate che hanno davvero parlato del tema o del prodotto.",
    concetto: "Credibilita' presa in prestito.",
    clip: "Loghi delle testate in sequenza, due secondi l'uno.",
  },

  // ── Soluzione ───────────────────────────────────────────────────────────
  {
    id: "buona_notizia", label: "La buona notizia", durata: 6,
    obiettivo: "Girare il tono: esiste una via d'uscita.",
    regola: "Frase di svolta breve. Da qui in poi il tono è di sollievo, non di allarme.",
    concetto: "Il tono gira: si esce.",
    clip: "Cambio di luce netto: dal buio al giorno.",
  },
  {
    id: "prodotto", label: "Il prodotto", durata: 8,
    obiettivo: "Presentare la soluzione come conseguenza naturale di quanto detto.",
    regola: "Nomina il prodotto e collegalo esplicitamente alla causa vera già spiegata.",
    concetto: "La soluzione come conseguenza di cio' che hai detto.",
    clip: "Il prodotto in mano, presentato per la prima volta.",
  },
  {
    id: "meccanismo_unico", label: "Il meccanismo unico", durata: 10,
    scene: 3,
    arco: [
      "Il meccanismo, nominato: una frase che si ricorda e che nessun concorrente può dire.",
      "Come lavora dentro: la catena causa→effetto che si può vedere a occhi chiusi.",
      "Perché cambia il risultato proprio dove le alternative si fermano.",
    ],
    obiettivo: "Dare un motivo per cui funziona, diverso da tutti gli altri.",
    regola: "Spiega COME agisce, con un nome riconoscibile per il meccanismo. Semplice, visivo, una cosa sola.",
    concetto: "Perche' funziona, e perche' solo questo.",
    clip: "Animazione del meccanismo con il suo nome a schermo.",
  },
  {
    id: "come_funziona", label: "Come si usa", durata: 8,
    scene: 2,
    arco: [
      "I passi d'uso, uno per uno: cosa si fa la prima volta.",
      "Cosa si sente o si nota subito: il primo segnale che sta lavorando.",
    ],
    obiettivo: "Togliere l'attrito: sembra facile.",
    regola: "I passaggi reali, contati (uno, due, tre). Se sono più di tre, sono troppi.",
    concetto: "Sembra facile perche' lo e'.",
    clip: "Tre passaggi mostrati in tre inquadrature numerate.",
  },
  {
    id: "facile", label: "È facilissimo", durata: 6,
    obiettivo: "Abbattere l'obiezione dello sforzo.",
    regola: "Confronta col tempo e la fatica di ciò che fanno adesso.",
    concetto: "Meno fatica di cio' che fai adesso.",
    clip: "Confronto di tempo: prima lunghissimo, dopo un gesto.",
  },
  {
    id: "caratteristiche", label: "Caratteristiche", durata: 8,
    scene: 2,
    arco: [
      "Le caratteristiche che si vedono e si toccano: materiali, misure, come è fatto.",
      "La caratteristica che spiega il prezzo: quella che di solito manca.",
    ],
    obiettivo: "Dare sostanza materiale al prodotto.",
    regola: "Ogni caratteristica seguita dal suo beneficio. Solo caratteristiche vere del prodotto reale.",
    concetto: "Ogni caratteristica col suo beneficio.",
    clip: "Macro sulle parti del prodotto, una per caratteristica.",
  },
  {
    id: "dimostrazione", label: "Dimostrazione", durata: 8,
    scene: 2,
    arco: [
      "La prova in camera: cosa si vede accadere, senza parole grosse.",
      "Il dettaglio che non si può fingere: lo zoom che convince gli scettici.",
    ],
    obiettivo: "Far vedere il prodotto in funzione.",
    regola: "Si vede, non si racconta. Il parlato accompagna l'immagine.",
    concetto: "Si vede, non si racconta.",
    clip: "Piano fisso sul prodotto che lavora, presa diretta.",
  },
  {
    id: "benefici", label: "I benefici", durata: 8,
    scene: 2,
    arco: [
      "I due benefici più forti, come li vive il cliente nella giornata.",
      "Il beneficio inatteso: quello che non cercava, e che lo fa parlare del prodotto.",
    ],
    obiettivo: "Tradurre il prodotto in vita quotidiana migliore.",
    regola: "Tre benefici, ognuno come scena vissuta. Nessuna promessa di guarigione.",
    concetto: "Il prodotto tradotto in vita quotidiana.",
    clip: "Tre scene di vita migliorata, luce calda.",
  },
  {
    id: "future_pacing", label: "Come sarà la tua vita", durata: 8,
    scene: 2,
    arco: [
      "La prima settimana: cosa cambia subito nella giornata.",
      "Fra un mese: la nuova normalità, descritta come una scena.",
    ],
    obiettivo: "Far vivere il dopo in anticipo.",
    regola: "Futuro concreto e quotidiano, seconda persona. Un momento preciso della giornata.",
    concetto: "Il dopo vissuto in anticipo.",
    clip: "Mattina dopo: sveglia riposata, partner che sorride.",
  },
  {
    id: "vs_competizione", label: "Contro le alternative", durata: 8,
    scene: 2,
    arco: [
      "Il confronto onesto: cosa fa l'alternativa e dove si ferma.",
      "Il punto in cui questo prodotto continua: la differenza che si tocca.",
    ],
    obiettivo: "Spostare il confronto sul terreno dove si vince.",
    regola: "Confronta con la categoria di alternative, mai con un marchio nominato. Un solo criterio di confronto.",
    concetto: "Il confronto sul terreno dove vinci.",
    clip: "Split screen: categoria alternativa contro il prodotto.",
  },
  {
    id: "obiezioni", label: "Obiezioni", durata: 8,
    scene: 2,
    arco: [
      "L'obiezione più grossa, detta ad alta voce prima che la pensi lui.",
      "La risposta concreta, con la prova — mai difensiva.",
    ],
    obiettivo: "Togliere il motivo per rimandare.",
    regola: "Nomina l'obiezione con le parole del cliente e rispondi con un fatto.",
    concetto: "Togliere il motivo per rimandare.",
    clip: "Volto in camera che risponde diretto, come in una conversazione.",
  },

  // ── Prova ───────────────────────────────────────────────────────────────
  {
    id: "prova_sociale", label: "Prova sociale: i numeri", durata: 7,
    obiettivo: "Rendere la scelta già presa da altri.",
    regola: "Numero di clienti o unità vendute. Solo cifre vere: un numero gonfiato è una bugia verificabile.",
    concetto: "La scelta l'hanno gia' fatta altri.",
    clip: "Numeri grandi a schermo su montaggio di clienti.",
  },
  {
    id: "testimonianze", label: "Testimonianze", durata: 9,
    scene: 2,
    arco: [
      "La prima voce: chi è, cosa provava prima, con le sue parole.",
      "La seconda voce: un profilo diverso, lo stesso risultato — il pattern, non il caso.",
    ],
    obiettivo: "Far dire il risultato a chi non vende.",
    regola: "Testimonianze reali con dettaglio specifico. Se non ce ne sono ancora, salta la sezione.",
    concetto: "Lo dice chi non vende.",
    clip: "Video verticali di clienti veri, qualita' volutamente ruvida.",
  },
  {
    id: "testimonianze_simili", label: "Testimonianze identiche a te", durata: 9,
    obiettivo: "Massimizzare l'identificazione: stessa età, stessa vita.",
    regola: "Scegli testimonianze del profilo esatto del pubblico. Reali.",
    concetto: "Stessa eta', stessa vita, stesso problema.",
    clip: "Clienti del profilo esatto del pubblico.",
  },
  {
    id: "prima_dopo", label: "Prima e dopo", durata: 8,
    scene: 2,
    arco: [
      "Il prima, onesto: la situazione di partenza senza esagerare.",
      "Il dopo, col tempo dichiarato: quanto ci è voluto davvero.",
    ],
    obiettivo: "Mostrare il salto, non descriverlo.",
    regola: "Immagini reali dello stesso soggetto. Vietato ricostruirle in AI e presentarle come vere.",
    concetto: "Il salto si mostra, non si descrive.",
    clip: "Prima/dopo dello stesso soggetto, stessa inquadratura.",
  },
  {
    id: "migliaia", label: "Ha funzionato per migliaia", durata: 7,
    obiettivo: "Trasformare il caso singolo in regola.",
    regola: "Dal caso raccontato prima alla platea. Numeri veri.",
    concetto: "Dal caso singolo alla regola.",
    clip: "Griglia di volti o di messaggi di clienti.",
  },

  // ── Chiusura ────────────────────────────────────────────────────────────
  {
    id: "garanzia", label: "Garanzia", durata: 6,
    obiettivo: "Spostare il rischio da chi compra a chi vende.",
    regola: "Termini reali della garanzia, detti in modo semplice. Per il COD: si paga alla consegna, ed è la leva più forte che abbiamo.",
    concetto: "Il rischio passa a chi vende.",
    clip: "Testo grande della garanzia, voce che la legge.",
  },
  {
    id: "cod_fiducia", label: "Paghi alla consegna", durata: 6,
    obiettivo: "Togliere il rischio percepito del pagamento anticipato.",
    regola: "Il contrassegno detto come vantaggio: «non paghi niente adesso, paghi al corriere quando ce l'hai in mano».",
    concetto: "Non paghi niente adesso.",
    clip: "Il corriere che consegna e il cliente che paga alla porta.",
  },
  {
    id: "bonus", label: "Bonus inclusi", durata: 6,
    obiettivo: "Alzare il valore percepito senza toccare il prezzo.",
    regola: "Bonus realmente inclusi nell'ordine, con il loro valore.",
    concetto: "Piu' valore senza toccare il prezzo.",
    clip: "I bonus impilati accanto al prodotto.",
  },
  {
    id: "sconto", label: "Sconto", durata: 6,
    obiettivo: "Dare il motivo economico per decidere adesso.",
    regola: "Sconto reale e attivo. Uno sconto permanente spacciato per temporaneo si vede, e brucia la fiducia.",
    concetto: "Il motivo economico per decidere adesso.",
    clip: "Prezzo barrato e nuovo prezzo, grande.",
  },
  {
    id: "urgenza", label: "Urgenza / scorte", durata: 6,
    obiettivo: "Togliere il «ci penso».",
    regola: "Solo urgenza vera: scadenza reale o scorte reali.",
    concetto: "Togliere il 'ci penso'.",
    clip: "Contatore o magazzino che si svuota.",
  },
  {
    id: "presupporre", label: "Presupporre l'acquisto", durata: 6,
    obiettivo: "Far immaginare il pacco già arrivato.",
    regola: "Parla del dopo-ordine come se fosse già successo: la consegna, la prima notte, il primo uso.",
    concetto: "Il pacco e' gia' arrivato.",
    clip: "Unboxing sul tavolo di casa.",
  },
  {
    id: "regalo", label: "Oppure regalalo", durata: 6,
    obiettivo: "Aprire una seconda occasione d'acquisto.",
    regola: "Suggerisci la persona a cui regalarlo, con la scena del momento in cui lo riceve.",
    concetto: "Una seconda occasione d'acquisto.",
    clip: "La scena del regalo ricevuto.",
  },
  {
    id: "aov", label: "Copy per alzare lo scontrino", durata: 6,
    obiettivo: "Portare dal pezzo singolo alla confezione multipla.",
    regola: "Motivo concreto per prenderne più di uno: durata del trattamento, seconda unità, per il partner.",
    concetto: "Dal pezzo singolo alla confezione.",
    clip: "Confronto fra una unita' e il pacco multiplo.",
  },
  {
    id: "altruismo", label: "Ogni acquisto restituisce", durata: 6,
    obiettivo: "Aggiungere un motivo non economico.",
    regola: "Solo se l'iniziativa esiste davvero.",
    concetto: "Un motivo che non e' il prezzo.",
    clip: "L'iniziativa reale, ripresa dal vero.",
  },
  {
    id: "cta", label: "Chiamata all'azione", durata: 6,
    obiettivo: "Dire esattamente cosa fare adesso.",
    regola: "Un verbo, un posto, un risultato. Niente elenco di opzioni: una sola azione.",
    concetto: "Un verbo, un posto, un risultato.",
    clip: "Volto in camera + bottone a schermo.",
  },
  {
    id: "cta_urgenza", label: "CTA con urgenza", durata: 6,
    obiettivo: "Chiudere unendo azione e scadenza.",
    regola: "Azione + motivo per farlo adesso, nella stessa frase.",
    concetto: "Azione e scadenza nella stessa frase.",
    clip: "Volto in camera, testo con la scadenza sotto.",
  },
  {
    id: "cta_identita", label: "CTA per identità", durata: 6,
    obiettivo: "Far sentire chiamati i profili diversi di pubblico.",
    regola: "«Se sei [profilo], allora…» ripetuto per due o tre profili.",
    concetto: "Chiamare i profili uno per uno.",
    clip: "Tre inquadrature diverse, una per profilo.",
  },
  {
    id: "cta_seconda", label: "Seconda CTA", durata: 5,
    obiettivo: "Riprendere chi non ha agito la prima volta.",
    regola: "Più breve e più diretta della prima. Stessa azione, mai una diversa.",
    concetto: "Riprendere chi non ha agito.",
    clip: "Ripresa piu' stretta della prima CTA.",
  },
  {
    id: "scetticismo", label: "Anticipa lo scetticismo", durata: 7,
    obiettivo: "Dire ad alta voce ciò che stanno pensando.",
    regola: "«So cosa stai pensando…» seguito dall'obiezione vera e da una risposta di fatto.",
    concetto: "Dire ad alta voce cio' che pensano.",
    clip: "Volto vicinissimo, tono confidenziale.",
  },
  {
    id: "big_promise", label: "Grande promessa", durata: 6,
    obiettivo: "Riassumere tutto in una frase che resta.",
    regola: "Una frase sola, memorabile, che il cliente potrebbe ripetere a un amico.",
    concetto: "La frase che ripeteranno a un amico.",
    clip: "Volto fermo, silenzio dopo la frase.",
  },
  {
    id: "outro_frase", label: "Frase di chiusura", durata: 5,
    obiettivo: "Lasciare un marchio in testa.",
    regola: "Slogan breve e ritmato, ripetibile.",
    concetto: "Il marchio che resta in testa.",
    clip: "Logo + claim, due secondi.",
  },
  {
    id: "identita_target", label: "Per chi è", durata: 6,
    obiettivo: "Escludere chi non serve, includere chi conta.",
    regola: "Descrivi il profilo esatto del pubblico: chi si riconosce si sente scelto.",
    concetto: "Chi si riconosce si sente scelto.",
    clip: "Montaggio di persone del profilo esatto.",
  },
  {
    id: "info_shock", label: "Informazione che spiazza", durata: 8,
    scene: 2,
    arco: [
      "Il dato che spiazza, secco: una frase sola.",
      "Perché è vero, e cosa implica per chi guarda.",
    ],
    obiettivo: "Dare un fatto che cambia la percezione del problema.",
    regola: "Un fatto vero e verificabile, il più controintuitivo che hai.",
    concetto: "Il fatto che ribalta la percezione.",
    clip: "Grafica del dato, tenuta a schermo abbastanza da leggerla.",
  },
  // ── Scala skeleton (skill Starpop: «What happens if you ___?») ──────────
  {
    id: "hook_cosa_succede", label: "Hook: che succede se…", durata: 5,
    obiettivo: "Aprire il buco di curiosità che si chiude solo a fine video.",
    regola: "Una domanda-scala: «Cosa succede se […] ogni notte?» / «E se non lo sistemassi MAI?». Seconda persona, presente. Niente marca.",
    concetto: "La domanda a cui si può rispondere solo guardando la scala fino in fondo.",
    clip: "Lo scheletro hero nel mondo scelto, primo gradino della scala, campo largo che stabilisce.",
  },
  {
    id: "scala_inizio", label: "Scala: primo gradino", durata: 6,
    obiettivo: "Il punto di partenza concreto: Giorno 1 (o quantità 1).",
    regola: "Una frase, un'immagine fisica precisa di com'è l'inizio — spesso deludente o scomodo («Giorno 1: acqua gessosa, ti senti truffato»). Voce da swipe-file: frasi corte, niente corporate.",
    concetto: "La scala parte dal realismo, non dalla promessa.",
    clip: "Lo scheletro vive il gradino: stessa reference hero, situazione del Giorno 1.",
  },
  {
    id: "scala_mezzo", label: "Scala: l'escalation", durata: 7,
    scene: 2,
    arco: [
      "L'escalation: il tentativo più grosso, il fallimento più visibile.",
      "Il fondo: il momento in cui sembrava senza uscita — un attimo prima della svolta.",
    ],
    obiettivo: "Far salire la posta: Giorno 30 (o il gradino di mezzo). Qui si sente il cambiamento.",
    regola: "Una frase, intensità maggiore della precedente. Un'immagine fisica per gradino, mai due idee nello stesso beat.",
    concetto: "Ogni gradino DEVE essere più forte del precedente, o la scala crolla.",
    clip: "Taglio diverso dal gradino prima (medio, o due-shot con comparsa che reagisce).",
  },
  {
    id: "svolta_prodotto", label: "La svolta: entra il prodotto", durata: 6,
    obiettivo: "Il prodotto entra sulla scala con UNA svolta pulita, come causa del cambio di pendenza.",
    regola: "Una frase sola che lega il gradino al prodotto. Non una presentazione: una causa. «Poi metti il bite, e…».",
    concetto: "Il prodotto non si presenta: cambia la direzione della scala.",
    clip: "Primo piano del prodotto maneggiato dallo scheletro — reference del prodotto vero allegata.",
  },
  {
    id: "scala_payoff", label: "Scala: il payoff", durata: 7,
    obiettivo: "Chiudere il loop del hook: trionfo (trasformato) o catastrofe (se non agisci).",
    regola: "Il gradino finale (Giorno 365) risponde alla domanda d'apertura. Trionfo visivo o rovina visiva, mai tiepido.",
    concetto: "Il buco aperto dal hook si chiude QUI, non prima.",
    clip: "Il trionfo: lo scheletro trasformato/incoronato con chi lo ammira — o la catastrofe, a tutto quadro.",
  },
  // ── Io sono X (skill talking-object: «I am X. I do Y. So Z.») ───────────
  {
    id: "hook_villain", label: "Hook: parla il cattivo", durata: 6,
    obiettivo: "Il problema personificato si presenta e rivendica il danno: massimo dramma in apertura.",
    regola: "La struttura al negativo: «Io sono X. Io sono il motivo per cui […]». Voce del cattivo, tono compiaciuto. Il visivo mostra il danno mentre lo dice.",
    concetto: "Il problema con una faccia fa più paura del problema descritto.",
    clip: "Il personaggio-cattivo parla in camera nel suo ambiente; l'ambiente REAGISCE al danno che rivendica.",
  },
  {
    id: "io_sono", label: "Io sono X", durata: 5,
    obiettivo: "Il personaggio-eroe si presenta: il momento di rivelazione del character.",
    regola: "«Io sono X» + una qualità. L'arrivo è una rivelazione: entra in scena da una direzione dichiarata, mai già lì fermo.",
    concetto: "Ogni «io sono» è un ingresso in scena, non una didascalia.",
    clip: "Il personaggio entra (direzione dichiarata) e guarda in camera. Tavola del personaggio riallegata.",
  },
  {
    id: "io_faccio", label: "Io faccio Y", durata: 7,
    obiettivo: "Il meccanismo, mostrato: cosa fa fisicamente il personaggio.",
    regola: "Una azione fisica visibile e concreta («sigillo i buchi», «apro la via aerea») — mai benefici astratti: la riga deve diventare un visivo. Il visivo è la PROVA della riga.",
    concetto: "Il meccanismo si mostra, non si dichiara. A volume zero si deve capire lo stesso.",
    clip: "Il personaggio COMPIE l'azione e l'ambiente reagisce (crepe che si chiudono, luce che cambia). Tre livelli di moto.",
  },
  {
    id: "quindi_tu", label: "Quindi a te succede Z", durata: 6,
    obiettivo: "La conseguenza per chi guarda: fisica, viscerale, vedibile.",
    regola: "Seconda persona: «quindi tu dormi / lei dorme accanto a te». Conseguenza fisica, non emozione astratta.",
    concetto: "Il ponte meccanismo → vita di chi guarda.",
    clip: "Lo stacco sul mondo di chi guarda: la scena di vita che il meccanismo rende possibile.",
  },
  // ── Il monologo del cattivo, completato ──────────────────────────────────
  //
  // Le quattro sezioni che mancavano per costruire l'architettura intera. È la
  // stessa spina dorsale di sempre — problema, meccanismo, soluzioni fallite,
  // soluzione, prova, offerta — ma recitata da personaggi invece che
  // raccontata. Ed è per questo che va d'accordo con l'animazione meglio di
  // qualsiasi altro formato: qui ogni voce ha un corpo da far vedere.
  //
  // La parte che rende questa architettura più redditizia di un'ad in UGC è
  // proprio la spiegazione del meccanismo: nel parlato di una persona è il
  // pezzo noioso che si attraversa di corsa, qui è la parte più guardabile.
  {
    id: "difese_nemico", label: "Le difese del nemico", durata: 8,
    scene: 2,
    arco: [
      "Il cattivo si vanta della prima difesa: fisica, vedibile.",
      "La seconda difesa, quella che ha sempre funzionato: la superbia un attimo prima della caduta.",
    ],
    obiettivo: "Spiegare, in bocca al cattivo, perché finora non ha funzionato niente — e togliere la colpa a chi guarda.",
    regola: "Il cattivo si vanta delle sue difese in prima persona: «ho costruito queste pareti perché il tuo sistema immunitario non mi veda». La difesa deve essere una struttura FISICA e vedibile, non un concetto: è la cosa che la soluzione dovrà rompere più avanti.",
    concetto: "Se il nemico si è difeso, chi guarda non ha fallito: è stato ostacolato. È il momento in cui smette di sentirsi stupido e comincia ad ascoltare.",
    clip: "Il cattivo mostra la sua difesa e la accarezza: la parete, il velo, lo strato. Si vede da cosa è fatta, perché dopo la vedremo cedere.",
  },
  {
    id: "confessione", label: "La confessione delle alternative", durata: 9,
    scene: 3,
    arco: [
      "La prima alternativa confessa il suo limite tecnico, in prima persona.",
      "La seconda confessa: un limite diverso, stessa onestà.",
      "La terza chiude il pattern: tutte fermate dallo stesso muro.",
    ],
    obiettivo: "Bruciare ogni soluzione che chi guarda ha già provato, senza attaccare nessuno: la fa confessare da sola.",
    regola: "Ogni alternativa parla in prima persona e AMMETTE il proprio limite — non il proprio male: il limite. «Sono la capsula: l'acido dello stomaco mi scioglie prima che io arrivi.» «Sono la caramella gommosa: sono soprattutto zucchero.» Un limite tecnico e verificabile per ciascuna, mai un insulto. Da due a quattro voci, non di più.",
    concetto: "Chi guarda ha già speso soldi altrove. Finché non capisce PERCHÉ quei soldi non hanno funzionato, la tua soluzione è la prossima della lista — non la risposta.",
    clip: "Ogni alternativa entra in scena, dice la sua riga e si ritira o cede fisicamente (si scioglie, si sgonfia, si spezza). Una per clip, stessa inquadratura per tutte: è il ritmo che fa la sequenza.",
  },
  {
    id: "squadra_ingredienti", label: "La squadra si presenta", durata: 10,
    scene: 3,
    arco: [
      "Il primo ingrediente si presenta: UN compito, contro una difesa nominata prima.",
      "Il secondo ingrediente: compito diverso, difesa diversa.",
      "Il terzo completa la squadra: insieme coprono ciò che da soli non potevano.",
    ],
    obiettivo: "Trasformare la lista degli ingredienti nella squadra che risolve: ognuno con un compito solo.",
    regola: "Un ingrediente per volta, «io sono X, io faccio Y» — UN compito ciascuno, mai due. Il compito deve rispondere a una difesa nominata prima. Da tre a cinque, poi si fermano: oltre, chi guarda smette di contare.",
    concetto: "Un ingrediente da solo è un nome. Una squadra che si assembla è una storia, e ogni membro è la risposta a un problema che hai già visto in faccia.",
    clip: "Gli ingredienti entrano uno per uno da una direzione dichiarata e si mettono in fila: la formazione si compone sotto gli occhi. Riallega la scheda di ognuno.",
  },
  {
    id: "contenitore", label: "Il prodotto è il contenitore", durata: 7,
    obiettivo: "Far entrare il prodotto come la cosa che TIENE la squadra, non come un nuovo personaggio.",
    regola: "Il prodotto non si presenta e non parla: arriva e i personaggi entrano dentro di lui. Il nome del prodotto si dice una volta sola, qui. L'etichetta deve corrispondere alla foto del prodotto vero, allegata a questa clip.",
    concetto: "Se il prodotto parla come gli altri diventa un personaggio fra tanti. Se li contiene, diventa l'unico modo di averli tutti.",
    clip: "Il prodotto entra in scena e gli ingredienti-personaggi vengono risucchiati o salgono dentro; l'etichetta resta nitida e leggibile. Foto del prodotto allegata.",
  },

  // ── I battiti degli archi della Ad Angles Series ─────────────────────────
  // Dodici sezioni che nel catalogo non c'erano, e nessuna e' un sinonimo di
  // una gia' presente: sono i battiti su cui i quattro archi si reggono, cioe'
  // esattamente i punti in cui quegli archi si rompono.
  {
    id: "non_e_colpa_tua", label: "Non e' colpa tua", durata: 8,
    obiettivo: "Togliere la colpa di dosso a chi guarda, e spostarla sulla causa vera.",
    regola: "Una riga sola, detta piano: non ha fallito lei, sono falliti i rimedi. Mai una scusa, mai consolazione: una spiegazione. Va prima della meta' dell'ad.",
    concetto: "Il trasferimento di colpa: e' il battito che trasforma un'ad d'ansia in un'ad che vende.",
    clip: "Primo piano fermo, nessun movimento di camera: qui la frase deve pesare piu' dell'immagine.",
  },
  {
    id: "specchio", label: "Lo specchio", durata: 6,
    obiettivo: "Far sentire riconosciuto chi guarda, prima di vendere qualunque cosa.",
    regola: "Si nomina il TRATTO, mai la condizione. Niente prodotto, niente beneficio, niente marca. Una descrizione cosi' precisa che chi guarda si ferma perche' e' sua.",
    concetto: "Nessuno scorre oltre una descrizione accurata di se' stesso.",
    clip: "Volto in camera, luce morbida, niente prodotto in campo.",
  },
  {
    id: "rituale", label: "Il rituale", durata: 6,
    obiettivo: "Attaccare al prodotto un gesto piccolo e ripetibile.",
    regola: "Dieci secondi, dentro un'abitudine che c'e' gia'. Non una pratica nuova da imparare: una da agganciare. Senza rituale non c'e' storia di ritenzione, e senza ritenzione non c'e' secondo acquisto.",
    concetto: "Un gesto ripetuto diventa un'identita': il prodotto e' la scheda elettorale.",
    clip: "Le mani che fanno il gesto, in tempo reale, senza tagli.",
  },
  {
    id: "appartenenza", label: "L'invito", durata: 6,
    obiettivo: "Chiudere con un invito, non con un comando.",
    regola: "«Spero che ti unisca a noi», mai «compra ora». Il «tu» diventa «noi». Un imperativo qui spezza in un secondo il minuto passato a far sentire visto qualcuno.",
    concetto: "L'arco dell'identita' si chiude sull'appartenenza: si entra, non si acquista.",
    clip: "Piu' persone, o la comunita' mostrata: l'unico punto dell'arco in cui il singolo esce dal campo.",
  },
  {
    id: "drop_in", label: "Drop-in (a meta' frase)", durata: 6,
    obiettivo: "Entrare nella conversazione sulla frase piu' interessante, senza contesto.",
    regola: "La prima frase deve funzionare con zero contesto: e' tutto il provino. Si comincia a meta' discorso, come se il taglio fosse di un montatore. Niente presentazioni, niente saluti, niente «oggi parliamo di».",
    concetto: "Chi guarda non e' il destinatario: sta origliando, e per questo si sporge.",
    clip: "Due microfoni, campo largo sul tavolo, la conversazione gia' cominciata.",
  },
  {
    id: "fatto_che_autorizza", label: "Il fatto che autorizza", durata: 6,
    obiettivo: "Rendere credibile l'affermazione con un numero o una credenziale, subito.",
    regola: "Uno solo per ad, e presto. Senza, il ribaltamento e' un'opinione contraria; con, e' un fatto. Deve essere verificabile: un numero inventato qui non fallisce, convince.",
    concetto: "Un numero regge tutto il meccanismo. E' la licenza per dire il resto.",
    clip: "L'ospite che lo dice, con il numero anche in sovrimpressione.",
  },
  {
    id: "reazione", label: "La reazione del conduttore", durata: 5,
    obiettivo: "Incidere la prova sociale dentro la clip.",
    regola: "La pausa, poi «aspetta, ripeti quel numero». Il conduttore chiede quello che sta pensando chi guarda. Non aggiunge informazione: aggiunge il permesso di stupirsi.",
    concetto: "Uno strato, non un battito autonomo: senza un meccanismo sotto e' una faccia stupita davanti al nulla.",
    clip: "Stacco sul conduttore, reazione vera, nessuna battuta scritta a effetto.",
  },
  {
    id: "atterraggio_morbido", label: "Atterraggio morbido", durata: 6,
    obiettivo: "Chiudere senza che la conversazione diventi una promozione.",
    regola: "La chiusura e' una scelta, non un comando. Il prodotto entra nella SOVRIMPRESSIONE e nella didascalia, mai nel parlato: ogni battuta che vende uccide l'illusione di origliare.",
    concetto: "La conversazione vende il meccanismo, la grafica vende il prodotto.",
    clip: "I due che chiudono il discorso; il logo e il bottone solo in sovrimpressione.",
  },
  {
    id: "il_conteggio", label: "Il conteggio", durata: 5,
    obiettivo: "Promettere una lista numerata, e impegnarsi sul numero.",
    regola: "Il numero si dichiara nella prima riga: 5, 7 o 10. Un «i migliori» senza numero non apre nessuna lacuna.",
    concetto: "Un numero dichiarato e un ordine nascosto chiedono di essere completati.",
    clip: "Testo grande sul numero, prodotto appena accennato.",
  },
  {
    id: "la_lacuna", label: "La lacuna", durata: 6,
    obiettivo: "Aprire un buco che chi guarda non puo' chiudere da solo.",
    regola: "La scelta sbagliata, l'ingresso a sorpresa, il criterio che manca. Si lascia aperto APPOSTA: l'ad non risponde, la pagina risponde.",
    concetto: "Non «dovrei comprarlo», ma «quale prendo». La domanda cambia, e con lei il tipo di clic.",
    clip: "Il confronto mostrato, senza vincitore in campo.",
  },
  {
    id: "assaggio", label: "L'assaggio", durata: 5,
    obiettivo: "Far vedere una voce della lista, per provare che la lista esiste.",
    regola: "Una sola posizione, e deve sorprendere davvero. Una rivelazione prevedibile insegna a saltare la lista successiva.",
    concetto: "Una lista promessa e mai assaggiata e' una promessa; una assaggiata e' una prova.",
    clip: "Un solo elemento in primo piano, gli altri sfocati o coperti.",
  },
  {
    id: "vendi_il_clic", label: "Vendi il clic, non il prodotto", durata: 5,
    obiettivo: "Portare sulla pagina, senza chiudere la vendita nell'ad.",
    regola: "Nessun prezzo, nessuna offerta, nessuna classifica: quello e' il lavoro della pagina. Un'ad che comincia a classificare fa il lavoro della pagina in un decimo dello spazio.",
    concetto: "Un lavoro per strato: l'ad vende il clic, la lista chiude.",
    clip: "Il gesto verso il link, o solo la sovrimpressione con il richiamo alla lista.",
  },
];

export const sezioneById = (id: string | null | undefined): Sezione | null =>
  SEZIONI.find((s) => s.id === id) ?? null;

// I sette beat storici, da quando i flow non c'erano. Le ad gia' create non
// devono restare di serie B: si mappano sulla sezione equivalente, cosi' anche
// loro portano obiettivo, regola e concetto.
const DA_BEAT: Record<string, string> = {
  hook: "hook_curiosita",
  problema: "problema",
  agitazione: "pain_points",
  dimostrazione: "dimostrazione",
  prova: "testimonianze",
  offerta: "sconto",
  cta: "cta_urgenza",
};

/** La sezione di una scena: quella scelta, altrimenti dedotta dal vecchio beat. */
export function sezioneDiScena(section: string | null | undefined, beat: string | null | undefined): Sezione | null {
  return sezioneById(section) ?? sezioneById(DA_BEAT[String(beat ?? "").toLowerCase()] ?? "") ?? null;
}

// ── I flow ────────────────────────────────────────────────────────────────

export type Flow = {
  id: string;
  nome: string;
  /** la campagna da cui viene, con il suo risultato reale */
  fonte: string;
  /** quando conviene usarlo per ONYX */
  quando: string;
  sezioni: string[];
};

export const FLOWS: Flow[] = [
  {
    id: "root_cause_story", nome: "Causa nascosta + storia dell'esperto",
    fonte: "Ear Wax Remover — 25M views in 6 mesi",
    quando: "Il pubblico convive col problema da anni e ha già provato rimedi sbagliati. Il flow più forte per il russamento.",
    sezioni: ["hook_smetti", "peggiora", "conseguenze", "buona_notizia", "un_caso", "meccanismo_problema", "autorita", "prodotto", "prova_sociale", "sconto", "cta_urgenza"],
  },
  {
    id: "testimonianze_meccanismo", nome: "Testimonianze + meccanismo",
    fonte: "Weight Loss Pets — 3.1M views in 7 mesi",
    quando: "Quando hai già clienti soddisfatti e prima/dopo veri da mostrare.",
    sezioni: ["hook_domanda", "testimonianze", "benefici", "meccanismo_unico", "prova_sociale", "sconto", "cta"],
  },
  {
    id: "opportunita_facile", nome: "Metodo facile + autorità",
    fonte: "Amazon FBA Workshop — 22M views in 12 mesi",
    quando: "Quando la barriera è «sarà complicato».",
    sezioni: ["hook_curiosita", "testimonianze", "facile", "autorita", "testimonianze_simili", "prodotto", "vs_competizione", "bonus", "cta_urgenza"],
  },
  {
    id: "identita_vs_competizione", nome: "Identità + contro la concorrenza",
    fonte: "Coolina Knives — 11M views in 5 mesi",
    quando: "Mercato affollato: il pubblico conosce già le alternative.",
    sezioni: ["hook_identita", "vs_competizione", "future_pacing", "meccanismo_unico", "sconto", "regalo", "cta_urgenza"],
  },
  {
    id: "cospirazione_ingredienti", nome: "Cosa c'è dentro (cospirazione)",
    fonte: "Ritual Multivitamin — 18M views in 4 anni",
    quando: "Quando il concorrente ha un difetto reale e documentabile.",
    sezioni: ["info_shock", "cospirazione", "vs_competizione", "cospirazione", "prodotto", "meccanismo_unico", "studi", "identita_target"],
  },
  {
    id: "demo_pura", nome: "Dimostrazione pura",
    fonte: "GloLabs Cleo — 3M views in 7 mesi",
    quando: "Quando il prodotto fa una cosa che si VEDE. Poco parlato, molto visivo.",
    sezioni: ["hook_dimostrazione", "testimonianze", "info_shock", "benefici", "meccanismo_unico", "cta"],
  },
  {
    id: "beneficio_promessa", nome: "Beneficio → promessa",
    fonte: "Hello Fresh — 8.3M views in 3 mesi",
    quando: "Prodotto semplice, beneficio immediato da spiegare.",
    sezioni: ["hook_beneficio", "come_funziona", "prodotto", "benefici", "big_promise", "sconto", "cta"],
  },
  {
    id: "vsl_completa", nome: "VSL completa (storia lunga)",
    fonte: "UMZU Redwood — 19M views in 3 anni",
    quando: "Il flow più lungo e completo: pubblico freddo, prodotto che va spiegato.",
    sezioni: ["hook_domanda", "benefici", "meccanismo_unico", "autorita_incubo", "pain_points", "viaggio", "scoperta", "meccanismo_problema", "migliaia", "benefici", "cta_urgenza"],
  },
  {
    id: "problema_impossibile", nome: "Impossibile senza il prodotto",
    fonte: "Barton Diabetes — 15M views in 2 anni",
    quando: "Quando il pubblico prova ad arrangiarsi da solo.",
    sezioni: ["hook_beneficio", "problema", "perche_altri_falliscono", "vs_competizione", "autorita", "benefici", "cta"],
  },
  {
    id: "testimonianza_opportunita", nome: "Testimonianza → opportunità",
    fonte: "Dropshipping Course — 2.6M views in 4 anni",
    quando: "Quando la prova sociale è l'asset più forte che hai.",
    sezioni: ["hook_testimonianza", "pain_points", "facile", "come_funziona", "cta", "vs_competizione", "testimonianze", "cta_urgenza"],
  },
  {
    id: "testimonianza_scetticismo", nome: "Testimonianza + scetticismo anticipato",
    fonte: "Dropshipping #2 — 3M views in 2 anni",
    quando: "Offerta che sembra troppo bella: lo scetticismo va affrontato subito.",
    sezioni: ["hook_testimonianza", "scetticismo", "facile", "cta_seconda", "urgenza", "cta_urgenza"],
  },
  {
    id: "incubo_autorita", nome: "Incubo + autorità credibile",
    fonte: "Visionary Profits — 2.4M views in 6 mesi",
    quando: "Quando serve un esperto con la faccia e un messaggio urgente.",
    sezioni: ["hook_incubo", "autorita", "meccanismo_unico", "benefici", "cospirazione", "cta_urgenza"],
  },
  {
    id: "scoperta_valori", nome: "Scoperta + valori",
    fonte: "Earth Breeze — 264K views in 4 mesi",
    quando: "Quando il prodotto ha una ragione etica vera oltre al beneficio.",
    sezioni: ["hook_scoperta", "come_funziona", "caratteristiche", "garanzia", "cta_identita", "altruismo"],
  },
  {
    id: "promessa_caratteristiche", nome: "Promessa → caratteristiche → garanzia",
    fonte: "The Ridge — 7.2M views in 2 anni",
    quando: "Prodotto fisico ben fatto: si vende sulla qualità.",
    sezioni: ["hook_vs_competizione", "caratteristiche", "meccanismo_unico", "garanzia", "big_promise"],
  },
  {
    id: "immagina_offerta", nome: "Immagina + offerta piena",
    fonte: "4 Patriots — 1.9M views in 3 anni",
    quando: "Quando la chiusura è la parte forte: bonus, garanzia, scorte.",
    sezioni: ["hook_immagina", "caratteristiche", "presupporre", "benefici", "testimonianze", "garanzia", "sconto", "bonus", "cta", "urgenza"],
  },
  {
    id: "demo_obiezioni", nome: "Dimostrazione + obiezioni",
    fonte: "Foam Cleaner — 3.5M views in 6 mesi",
    quando: "Il flow più corto che converte: quattro sezioni.",
    sezioni: ["hook_dimostrazione", "benefici", "obiezioni", "sconto"],
  },
  {
    id: "scoperta_dolore", nome: "Scoperta + dolore quotidiano",
    fonte: "Portable Neck Massager — 1.1M views in 3 mesi",
    quando: "Problema fisico quotidiano, soluzione immediata.",
    sezioni: ["hook_scoperta", "pain_points", "come_funziona", "benefici", "urgenza"],
  },
  {
    id: "beneficio_garanzia", nome: "Beneficio + garanzia",
    fonte: "Bombas Socks — 1.3M views in 5 mesi",
    quando: "Prodotto semplice dove il rischio percepito è tutto.",
    sezioni: ["hook_beneficio", "come_funziona", "garanzia", "sconto"],
  },
  {
    id: "big_idea_ugc", nome: "Grande idea (UGC)",
    fonte: "Whoop UGC — 2.6M views in 2 mesi",
    quando: "Formato UGC breve, una sola idea forte.",
    sezioni: ["hook_vs_competizione", "info_shock", "caratteristiche", "cta_identita"],
  },
  {
    id: "beneficio_vs_competizione", nome: "Beneficio → perché ti serve",
    fonte: "Whoop Celebrity — 6.5M views in 8 mesi",
    quando: "Pubblico che conosce già la categoria.",
    sezioni: ["hook_beneficio", "prodotto", "vs_competizione", "benefici", "cta"],
  },
  {
    id: "domanda_meccanismo", nome: "Domanda → informazione shock",
    fonte: "Sundays Dog Food — 1.7M views in 12 mesi",
    quando: "Quando hai un fatto che ribalta la percezione del problema.",
    sezioni: ["hook_domanda", "info_shock", "vs_competizione", "meccanismo_unico", "outro_frase"],
  },
  {
    id: "sfida_prova", nome: "Sfida + prova sociale",
    fonte: "Snow Teeth White — 5.6M views in 4 mesi",
    quando: "Quando il risultato si vede in poco tempo ed è misurabile.",
    sezioni: ["hook_promessa_tempo", "vs_competizione", "benefici", "come_funziona", "prova_sociale", "testimonianze", "cta"],
  },
  {
    id: "problema_visivo", nome: "Problema visivo + meccanismo",
    fonte: "Ear Wax Remover #2 — 3.7M views in 4 mesi",
    quando: "Quando il problema si può mostrare da vicino.",
    sezioni: ["hook_problema", "big_promise", "dimostrazione", "meccanismo_unico", "prova_sociale", "sconto", "come_funziona", "vs_competizione", "cta"],
  },
  {
    id: "paradosso_trucco", nome: "Paradosso + un solo trucco",
    fonte: "VShred Weight Loss — 17M views in 2 anni",
    quando: "Quando il pubblico è convinto di una cosa falsa.",
    sezioni: ["hook_paradosso", "meccanismo_problema", "meccanismo_unico", "prodotto", "studi", "facile", "cta"],
  },
  {
    id: "urgenza_cospirazione", nome: "Messaggio urgente + cospirazione",
    fonte: "T2 Diabetes Lead — 15M views in 1 anno",
    quando: "Lead generation su pubblico molto freddo. Da maneggiare con cura: niente claim medici.",
    sezioni: ["hook_urgenza", "meccanismo_problema", "perche_altri_falliscono", "cospirazione", "migliaia", "cta", "urgenza"],
  },
  {
    id: "trucco_semplice", nome: "Un trucco semplice + scienza",
    fonte: "Vision Lead — 25M views in 4 mesi",
    quando: "Quando il meccanismo ha una base scientifica reale da citare.",
    sezioni: ["hook_scoperta", "meccanismo_problema", "scoperta", "vs_competizione", "media", "cta", "testimonianze_simili", "cospirazione", "urgenza"],
  },
  {
    id: "promessa_studio", nome: "Promessa + nuovo studio",
    fonte: "Metabolism Lead — 25M views in 6 mesi",
    quando: "Il flow più lungo per pubblico freddo con una scoperta da raccontare.",
    sezioni: ["hook_beneficio", "autorita", "scoperta", "prova_sociale", "viaggio", "pain_points", "perche_altri_falliscono", "testimonianze_simili", "cospirazione", "cta", "urgenza"],
  },
  {
    id: "recensione_dal_vivo", nome: "Recensione dal vivo",
    fonte: "Huel — 1.5M views in 4 mesi",
    quando: "Formato «lo provo mentre parlo»: molto adatto all'UGC.",
    sezioni: ["hook_promessa_tempo", "pain_points", "future_pacing", "obiezioni", "prodotto", "info_shock", "dimostrazione", "benefici"],
  },
  {
    id: "problema_statistica", nome: "Problema + promessa con numero",
    fonte: "Manual Hair Loss — 1.4M views in 12 mesi",
    quando: "Flow corto quando hai un dato reale da citare.",
    sezioni: ["hook_problema", "big_promise", "studi", "presupporre"],
  },
  {
    id: "dolore_soluzione_aov", nome: "Dolore → soluzione → scontrino",
    fonte: "Vegamour Hair Serum — 1.1M views in 5 mesi",
    quando: "Quando serve alzare il valore dell'ordine, non solo convertirlo.",
    sezioni: ["hook_problema", "pain_points", "prodotto", "future_pacing", "aov", "come_funziona", "aov"],
  },
  {
    id: "cod_italia", nome: "COD Italia (nostro)",
    fonte: "Adattamento per il contrassegno italiano",
    quando: "Il flow di casa: sfrutta il contrassegno come leva di fiducia, che negli USA non esiste.",
    sezioni: ["hook_problema", "pain_points", "meccanismo_problema", "prodotto", "meccanismo_unico", "dimostrazione", "testimonianze", "obiezioni", "cod_fiducia", "cta_urgenza"],
  },
  {
    id: "skeleton_scala", nome: "Che succede se… (scala skeleton)",
    fonte: "Viral «What happens if you ___?» Shorts — formato Starpop skeleton-ads",
    quando: "Prodotto che si accumula con l'uso quotidiano (trasformazione) o status quo che peggiora (costo dell'inazione). Voce-prima: narrazione intera, clip mute. Stili: famiglia skeleton.",
    sezioni: ["hook_cosa_succede", "scala_inizio", "scala_mezzo", "svolta_prodotto", "scala_payoff", "cta_urgenza"],
  },
  {
    id: "io_sono_x", nome: "Io sono X (personaggi parlanti)",
    fonte: "Formato Starpop talking-object — struttura «I am X. I do Y. So Z.»",
    quando: "Quando il prodotto/ingrediente può diventare un personaggio. Modulare: uno o più personaggi, ognuno col suo giro io sono → faccio → quindi. Variante «cattivo→eroe»: si apre con hook_villain. Stili: oggetto parlante, 3D educativo, famiglia clay.",
    sezioni: ["hook_villain", "io_sono", "io_faccio", "quindi_tu", "prodotto", "cta_urgenza"],
  },
  {
    id: "monologo_cattivo", nome: "Il monologo del cattivo (completo)",
    fonte: "Parassiti («siamo i tuoi parassiti, viviamo qui da anni») — 93 giorni in aria, pagina con 193 ad attive",
    quando: "L'architettura più forte dell'animazione, e la più lunga: il problema si presenta in prima persona, spiega come fa il danno, si vanta delle difese che ha costruito, poi ogni soluzione già provata confessa il proprio limite, gli ingredienti si presentano come squadra e il prodotto li contiene. Serve un prodotto con più ingredienti e un pubblico che ha già provato altro. Stili: famiglia clay, meccanismo in CGI, animazione.",
    sezioni: ["hook_villain", "io_faccio", "quindi_tu", "difese_nemico", "confessione", "squadra_ingredienti", "contenitore", "garanzia", "urgenza"],
  },
  {
    id: "processo_confessioni", nome: "Il processo alle alternative",
    fonte: "Mullein («ho messo sotto processo ogni prodotto: ecco cosa hanno confessato») — 107 giorni in aria",
    quando: "Mercato affollato in cui chi guarda ha già comprato due o tre alternative e nessuna ha funzionato. È la sezione «soluzioni fallite» portata a fare da spina dorsale di tutta l'ad, recitata come un'aula di tribunale. Più corto del monologo e più facile da girare: le voci si somigliano, quindi le clip si riusano.",
    sezioni: ["hook_vs_competizione", "confessione", "confessione", "meccanismo_unico", "contenitore", "prova_sociale", "cta_urgenza"],
  },
  {
    id: "paura_agency", nome: "Paura -> non e' colpa tua -> meccanismo -> controllo",
    fonte: "The Xstance (solette) - 429 giorni; MLab Flexi-Knee - 1.000 giorni; Red Rock - 1.985 giorni",
    quando: "Traffico freddo con un problema urgente e nominabile. Si distingue da «causa nascosta + storia dell'esperto» su due punti che sono tutta la differenza fra un'ad d'ansia e un'ad che vende: c'e' il trasferimento di colpa (prima della meta'), e si chiude sul controllo invece che sullo sconto - niente urgenza, niente catastrofe. Piano della piramide: corpo o sicurezza, quindi prova pesante e regole sanitarie al massimo.",
    sezioni: ["hook_smetti", "conseguenze", "meccanismo_problema", "non_e_colpa_tua", "perche_altri_falliscono", "prodotto", "meccanismo_unico", "garanzia", "testimonianze"],
  },
  {
    id: "identita_rituale", nome: "Visto -> distanza -> rituale -> appartenenza",
    fonte: "ZOX (bracciali) - 407 giorni, punteggio 91; Inner Mileage - 921 giorni; Veinci - 650 giorni",
    quando: "Mercati dove ogni affermazione e' gia' stata fatta due volte: non si vende cosa fa il prodotto, si vende chi e' chi lo usa. Nessuna affermazione sanitaria, quindi niente da farsi segnalare. Chiude con un INVITO: un imperativo qui spezza l'arco proprio sul CTA.",
    sezioni: ["specchio", "problema", "un_caso", "prodotto", "rituale", "appartenenza"],
  },
  {
    id: "podcast_origliato", nome: "Podcast: drop-in -> tensione -> meccanismo -> atterraggio",
    fonte: "Naked Harvest - 45 giorni, punteggio 91; Zapply - 46 giorni contro i 9 e 10 delle due sorelle uscite lo stesso mese",
    quando: "Traffico freddo che salta tutto cio' che sembra un'ad. Il set non e' il vantaggio: tre ad dello stesso brand con lo stesso studio e la stessa offerta hanno fatto 46, 10 e 9 giorni - e' cambiato solo il MOTIVO per cui quella conversazione esisteva. Il prodotto non entra mai nel parlato.",
    sezioni: ["drop_in", "fatto_che_autorizza", "reazione", "meccanismo_problema", "meccanismo_unico", "rituale", "atterraggio_morbido"],
  },
  {
    id: "listicle_feeder", nome: "Il feeder della lista: conteggio -> lacuna -> assaggio -> clic",
    fonte: "Prime Men's Health (ERODUS) - cinque varianti insieme, tutte a punteggio 100; Women's Wellness - 135 giorni",
    quando: "Chi sta gia' confrontando le opzioni. L'ad e' corta e usa e getta, la pagina numerata e' l'asset che dura mesi: si ruotano pacchi di creativita' contro una pagina ferma. Ed e' l'unico flow del catalogo in cui l'ad NON deve chiudere la vendita.",
    sezioni: ["il_conteggio", "la_lacuna", "assaggio", "vendi_il_clic"],
  },
];

export const flowById = (id: string | null | undefined): Flow | null =>
  FLOWS.find((f) => f.id === id) ?? null;

/** Le sezioni di un flow, già risolte. Le sezioni ignote vengono scartate. */
export function sezioniDelFlow(flowId: string | null | undefined): Sezione[] {
  const f = flowById(flowId);
  if (!f) return [];
  return f.sezioni.map(sezioneById).filter((s): s is Sezione => s !== null);
}

/** La durata prevista di un flow, per dire subito quanto verrà lunga l'ad.
    Conta le BATTUTE, non le sezioni: una sezione profonda dura di più. */
export function durataFlow(flowId: string | null | undefined): number {
  return sezioniDelFlow(flowId).reduce((t, s) => t + s.durata * (s.scene ?? 1), 0);
}

/** Quante battute (scene) produce un flow una volta applicato. */
export function battuteFlow(flowId: string | null | undefined): number {
  return sezioniDelFlow(flowId).reduce((t, s) => t + (s.scene ?? 1), 0);
}
