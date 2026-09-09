# Studio — 100 scenari d'uso, e cosa succede davvero

Scritto il 09/09/2026 partendo da tre cose: i dati veri (36 ads in 90 giorni,
6 ferme «da dirigere» con 41 scene di media, il flow di vendita scelto 3 volte
su 38, otto modi diversi di creare un'ad), il codice letto passo per passo, e
la domanda di chi lo usa: *voglio fare un'ad — dove mi inceppo?*

Non descrive cosa il sistema dovrebbe fare: dice, scenario per scenario,
**cosa succede oggi**. Le colonne sono tre:

- **✅ fatto** — funziona, ed è stato provato o letto nel codice;
- **⚠️ a metà** — il pezzo c'è ma manca la strada per usarlo, o funziona
  solo nel caso semplice;
- **❌ manca** — non esiste.

Un ⚠️ è più pericoloso di un ❌: la funzione sembra esserci.

«(oggi)» segna ciò che è stato corretto o costruito il 09/09.

---

## Parte A — la prima volta

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| A1 | Entro nello Studio senza aver collegato niente | `/studio` | ✅ | Il sentiero di onboarding mostra UNA tappa azionabile: «Collega il motore», col link. |
| A2 | Voglio vedere subito qualcosa di vero | `/studio/benvenuto` | ✅ | Una foto → la clip regalo. Senza motore lo dice al passo 1, non alla fine. |
| A3 | Chiedo il copy all'AI con la Bibbia vuota | `/studio/nuovo` | ⚠️ | Il copy esce, ma generico: la Bibbia è la tappa 2 dell'onboarding e non blocca. Un avviso «Bibbia sotto le 3 sezioni» al passo 3 manca. |
| A4 | Non ho un avatar e scelgo «Una persona che parla» | `/studio/nuovo` passo 2 | ✅ (oggi) | «Crealo adesso» senza uscire: nome + descrizione o foto, ritratto generato, entra come riferimento. |
| A5 | Ho un avatar ma senza foto di riferimento | `/studio/nuovo`, wizard | ✅ (oggi) | Non compare fra i volti e si dice perché; nel wizard completo è marcato «senza foto» e bloccato dove lo stile vive sul volto. |
| A6 | Claude non è collegato e voglio il copy scritto da lei | `/studio/nuovo` passo 2 | ✅ (oggi) | Blocco dichiarato con link a Integrazioni. Con il copy incollato si va avanti: l'import di forma non ha bisogno del modello. |
| A7 | KIE non è collegato | `/studio/nuovo` passo 3 | ✅ (oggi) | L'ad nasce lo stesso (copione e regia). L'avviso lo dice, il bottone lo dice, si atterra sul progetto invece che su una prova che fallirebbe. |
| A8 | Il tetto AI è a zero | `/studio/nuovo`, progetto | ✅ | Avviso al passo 3 con link a Motori; nel progetto i bottoni di generazione sono spenti con la guida accanto. |
| A9 | Non so quale formato scegliere | `/studio/nuovo` passo 1 | ✅ (oggi) | Dodici ricette in cinque famiglie: ognuna dice quando conviene, cosa le serve, quante clip escono e quanto costano. |
| A10 | Voglio decidere tutto io | `/studio/nuovo` → «Decido tutto io» | ✅ (oggi) | Il wizard completo si apre nella stessa pagina: ventinove stili, quaranta strutture, lingua e mercato, cartella. |

## Parte B — creare un'ad

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| B1 | Ho il copy e voglio la strada più corta | ricetta «Ho il copy: decidi tu» | ✅ | Legge, dichiara ogni scelta col perché, prova pilota. |
| B2 | Voglio un UGC classico col mio volto | ricetta «Una persona che parla» | ✅ (oggi) | Volto, copy o «lo scrive lei», nome → prova. Stile, struttura, formato e voce decisi e scritti. |
| B3 | Voglio un'ad senza volti, la più economica | ricetta «Voce fuori campo, nessuno in campo» | ✅ | Clip mute sul motore silenzioso (un quinto di Kling), voce unica incisa dopo. |
| B4 | Voglio un podcast a due | ricetta «Conversazione a due» | ✅ (oggi) | Va al percorso guidato (set, camere, copione). Prima di partire chiede due volti con foto: senza, il percorso si fermava al passo 1. |
| B5 | Voglio un'animazione in plastilina | ricetta «Plastilina che spiega» | ✅ (oggi) | Lo stile più usato dai brand (15 ads su 38) diventa una ricetta senza volto. |
| B6 | Voglio il monologo del cattivo | ricetta «Il monologo del cattivo» | ✅ (oggi) | Flow `monologo_cattivo` + clay puppet: nove sezioni, personaggi a tre tratti. |
| B7 | Voglio vedere il problema da dentro | ricetta «La camera entra dentro» | ✅ (oggi) | `cgi_meccanismo` + flow «Problema visivo + meccanismo». |
| B8 | Ho paura che capisca un'altra ad | prova pilota | ✅ | Una immagine, poi: va bene / rifai questa / correggi la regia. Procedendo si accodano solo i frame. |
| B9 | Chiudo la scheda a metà percorso | percorsi guidati | ⚠️ | Podcast, Autority, Voiceover e Auto hanno la bozza (a mano). L'ingresso a ricette no: dura tre passi e non paga niente prima della prova, ma il copy incollato si perde. |
| B10 | Non so che nome dare | `/studio/nuovo`, breadcrumb | ✅ (oggi) | Nome proposto dalla ricetta e dalla data; si rinomina dal breadcrumb del progetto (prima non si poteva). |
| B11 | Sbaglio ricetta al passo 2 | `/studio/nuovo` | ✅ | «Indietro» tiene copy, volto e nome. |
| B12 | Voglio un'ad in inglese per un brand italiano | `/studio/nuovo` passo 2 | ✅ | Il selettore mostra la lingua ereditata dal brand; la scelta congela la lingua sull'ad. |
| B13 | Voglio scegliere il flow fra i quaranta | wizard → Opzioni | ✅ | Nelle ricette il flow è deciso e dichiarato; chi vuole sceglierlo passa da «Decido tutto io». |
| B14 | Voglio partire dal video di un competitor | `/studio/framework` → Modelli; tab Riferimento | ⚠️ | Funziona, ma non è una ricetta: si passa dal Framework o si carica il video nel progetto. |
| B15 | Voglio cinque ads uguali con hook diversi | «Crea variante» | ⚠️ | Una variante alla volta, con il riuso di clip e ridoppio. Un lotto di hook non c'è. |

## Parte C — il copione

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| C1 | Incollo un copy con timestamp e [ON SCREEN] | import | ✅ | Durate vere, inserti b-roll, regia scritta sopra le indicazioni. |
| C2 | Incollo un copy senza indicazioni | import | ✅ | Spezzato per frasi sulla durata, mani e emozione dedotte. |
| C3 | Il copy è a due voci («Marco:», «Anna:») | podcast | ✅ / ⚠️ | Nel podcast chi parla si legge. In una ricetta a un volto le battute vanno tutte allo stesso: il dialogo va fatto col podcast. |
| C4 | Voglio che l'AI scriva il copy dalla Bibbia | Lavagna, `/studio/nuovo` | ✅ | Serve Claude, e lo si sa prima. |
| C5 | Voglio riscrivere una scena sola | Lavagna | ✅ | Varianti per sezione, si sceglie. |
| C6 | Cambio una battuta dopo aver generato la clip | Storyboard | ⚠️ | La regia si segna «da adattare»; la clip resta quella di prima e non c'è un ridoppio dal singolo campo — è la variante a farlo. |
| C7 | Voglio sapere quante parole reggono otto secondi | Storyboard, Lavagna | ✅ | Contatore sotto ogni battuta, corretto per lingua. |
| C8 | Voglio far approvare il copione | Storyboard | ✅ | «Scarica copione .txt». |
| C9 | Voglio una scena in mezzo | Storyboard | ⚠️ | «Aggiungi» mette in coda, poi «sposta»: due gesti per uno. |
| C10 | Cancello una scena e ci ripenso | Storyboard | ⚠️ | Chiede conferma prima; nessun annulla dopo. |

## Parte D — regia e Storyboard

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| D1 | L'ad ha il copione e nessuna regia (6 ads ferme qui, 41 scene di media) | prossimo passo | ✅ (oggi) | «Scrivi le regie mancanti» le scrive una alla volta, solo dove mancano. Prima portava allo Storyboard e lasciava cercare il bottone scena per scena. |
| D2 | Premo «Genera tutto» senza regie | Storyboard | ✅ (oggi) | Non più un vicolo cieco: propone di scriverle adesso. |
| D3 | Ho cambiato il copy e voglio rifare tutte le regie | Storyboard | ✅ | «Rivedi tutte le regie», una alla volta, con l'assetto sistemato. |
| D4 | Voglio un'idea in più in una scena | card scena | ✅ | «✦ idea creativa» integra nella regia; la battuta vince. |
| D5 | Il prodotto in mano o no | card scena | ✅ | Dedotte dal testo, scritte sulla scena, correggibili. |
| D6 | Voglio cambiare il volto su tutte le scene parlate | Direzione (chat, cast) | ✅ | Una frase, trenta scene. |
| D7 | Voglio un inserto su una battuta | Storyboard | ✅ | «＋ inserto su questa battuta», con tutti i controlli di una scena. |
| D8 | Voglio la foto vera del prodotto nell'inserto | card inserto | ✅ | Riferimenti sulla riga; il volto non si eredita negli inserti. |
| D9 | Voglio cambiare lo stile dell'ad dopo averla creata | — | ❌ | Nessuna azione aggiorna `style`: si fa una variante o una nuova ad. |
| D10 | Voglio un motore diverso per una scena sola | Direzione | ⚠️ | Il motore è dell'ad. Le mute e gli inserti vanno da soli sul silenzioso (oggi), ma una scelta per scena non c'è. |
| D11 | La card scena ha troppi controlli | Storyboard | ⚠️ | L'essenziale in vista e il resto chiuso, ma resta densa: è B5 del piano. |
| D12 | Voglio un fotogramma dalla libreria | card scena | ✅ | Picker dei frame, riordino col drag. |

## Parte E — generazioni, coda, budget

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| E1 | Premo «Genera tutto» | Storyboard | ✅ | Il conto prima (immagini, clip, euro) e la scelta di fermarsi ai frame. |
| E2 | Chiudo la scheda con la coda in corso | coda | ✅ | La coda vive sul server: il callback del fornitore tira la prossima. |
| E3 | Il conto KIE finisce a metà | coda, card scena | ✅ | Il brand è sospeso mezz'ora e riprova; «Riprendi coda» dopo la ricarica. L'errore si legge sulla scena e dice che non è la regia. |
| E4 | Il provider rifiuta il prompt (copyright, persona pubblica) | card scena | ✅ | Errore vero sulla scena, nessuna riprova automatica. |
| E5 | «recordInfo is null» (36 job in un giorno: chiave sbagliata) | card scena | ⚠️ | L'errore arriva sulla scena com'è: è la frase del fornitore, e non dice «controlla la chiave». |
| E6 | Voglio fermare una generazione | coda | ⚠️ | Le voci in attesa si annullano; una in volo no, è già pagata. |
| E7 | Quanto ho speso su questa ad | pagina progetto | ✅ | Immagini, clip, falliti, prenotato e speso. |
| E8 | Il badge dice budget a zero ma le clip escono | progetto | ✅ | Corretto: badge e prenotazione leggono la stessa settimana. |
| E9 | Rigenero il frame di una scena con la clip | card scena | ✅ | Conferma con il costo della clip che si perde. |
| E10 | Ripremo «Genera tutto» con un frame in volo | coda | ✅ | Il piano esclude ciò che è in volo. |
| E11 | Una clip muta paga l'audio del motore | coda | ✅ (oggi) | L'audio nativo solo dove si sente; le mute e gli inserti sul motore silenzioso. |
| E12 | Quanto manca? | Storyboard | ✅ | Previsione dalla mediana misurata, o «non lo so». |

## Parte F — volti, luoghi, voci

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| F1 | Creo un avatar da una foto | `/studio/avatar`, «crealo adesso» | ✅ | La foto entra come riferimento e in ogni generazione. |
| F2 | Creo un avatar da una descrizione | idem | ✅ | Ritratto generato; finché non arriva la casella non si sceglie. |
| F3 | Voglio che vesta sempre uguale | pannello avatar | ✅ | Vestiario: un campo, entra in ogni prompt. |
| F4 | Voglio la mia voce | `/studio/voce` | ✅ | ElevenLabs, clone o catalogo. |
| F5 | La stessa stanza in due ads | luoghi | ✅ | Riferimenti bloccati e inquadrature riusabili. |
| F6 | Le due camere del podcast guardano dallo stesso lato | podcast | ✅ | Regola dei 180 gradi scritta nel prompt, deterministica per ruolo. |
| F7 | Voglio un set già descritto | luoghi | ✅ | Dieci studi da catalogo, da adattare. |
| F8 | L'avatar cambia faccia fra le clip | generazione | ✅ | Foto allegate a ogni generazione; un motore senza riferimenti viene rifiutato con un avatar. |
| F9 | Ad in italiano, la voce nativa è brutta | strada audio | ⚠️ | La doppiata parte da sola (Kling + ElevenLabs + lip-sync), ma il lip-sync fallisce 5 volte su 21: InfiniTalk è il candidato da misurare. |
| F10 | Due volti nella stessa scena | card scena | ✅ | Layout split con le foto etichettate per lato. |

## Parte G — montaggio e consegna

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| G1 | Tutte le clip ci sono: e adesso? | prossimo passo | ✅ | «Montalo per me» con l'autoediting, altrimenti la Consegna. |
| G2 | Voglio decidere ordine e tagli | editor | ✅ | Un documento di montaggio, stessa regola dell'anteprima e del render. |
| G3 | Voglio provare un secondo montaggio | editor | ✅ | Versioni messe da parte, «usa questa» ri-normalizza. |
| G4 | Voglio i sottotitoli | editor | ⚠️ | On/off, ma cronometrati sulle parole, non al fotogramma. |
| G5 | Voglio la musica | editor | ✅ | Traccia nel montaggio, nel render. |
| G6 | Voglio l'MP4 senza installare niente | Finale | ✅ / ⚠️ | Worker su GitHub Actions; serve `RENDER_WORKER_URL` una volta. Se manca, la Finale lo dice dopo due ore e mezza — non prima. |
| G7 | Voglio il pacchetto per CapCut | Finale | ⚠️ | Quindici file uno per uno: manca lo zip (A6). |
| G8 | Avvisami quando l'MP4 è pronto | — | ❌ | Nessuna notifica (A7). |
| G9 | «Monta da solo» in un gesto | — | ⚠️ | Oggi: editor → proposta AI → salva → render. Un bottone solo manca (A5). |
| G10 | Pubblicare su Meta da qui | Finale → copy di pubblicazione | ⚠️ | Il testo principale, il titolo e la descrizione si scrivono (estratti dal copione, in due varianti). La pubblicazione vera resta fuori: si incolla in Ads Manager. |

## Parte H — varianti, lingue, riuso

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| H1 | Cambio l'apertura tenendo il resto | variante | ✅ | Uguale / ritocco / cambiata, col risparmio scritto prima. |
| H2 | Riscrivo per un altro pubblico | variante | ✅ | Ridoppio dove cambia solo la battuta. |
| H3 | La stessa ad in tedesco | Traduci | ✅ | Con le clip fatte: voce nuova, sottotitoli, editor. |
| H4 | Cambio lingua prima delle clip | — | ❌ | Nessuna azione sul progetto: si rifà dal wizard. |
| H5 | Doppiare un video che esiste già | `/studio/doppia` | ✅ | Trascrive, transcrea nel budget di parole, incide. |
| H6 | Salvare questa ad come modello per le prossime | — | ❌ | Le ricette sono di piattaforma; una ricetta del brand da un'ad finita è D8 del piano. |
| H7 | Riusare una clip in un'altra ad | libreria | ✅ | «Montaggio da libreria» crea il progetto dalle clip marcate. |
| H8 | Copiare un'ad a un altro brand | superadmin | ✅ | Trasferimento con rimappatura; non dal cliente. |

## Parte I — statiche, native, altro

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| I1 | Statiche da ads che funzionano | `/studio/statiche` | ✅ | Riferimenti × lingue × varianti, testo dentro l'immagine, tieni/scarta. |
| I2 | Una native lunga | `/studio/native` | ✅ | Clona, concetto, copy per statica; quattro hook. |
| I3 | Un'immagine da prompt | `/studio/genera` | ✅ | Il tavolo da disegno, con la spesa prenotata. |
| I4 | Seguire le ads dei competitor | Brandtracker | ✅ | Avvistamenti, durata, arena; Ad Library API per l'UE. |
| I5 | Parlare all'ad | Direzione chat | ✅ | Nove strumenti sull'assetto, non spende. |
| I6 | Usare il mio Claude Desktop | MCP | ✅ | Chiave, configurazione, verifica in tre passi. |

## Parte J — errori e situazioni brutte

| # | Scenario | Dove | Stato | Note |
|---|---|---|---|---|
| J1 | «Il bottone non fa niente» | Storyboard | ✅ | Ogni azione scrive il suo esito; il testo non torna al server finché non è salvato. |
| J2 | Elimino un'ad per sbaglio | home | ⚠️ | Conferma prima; nessun cestino dopo. |
| J3 | Elimino un frame usato dalla variante | libreria | ✅ | Il file si rimuove solo se nessun'altra riga lo usa. |
| J4 | Due schede aperte sulla stessa ad | generazione | ✅ | Presa server-side per (scena, tipo). |
| J5 | Il render aspetta da ore | Finale | ✅ | Da quanti minuti, come è stato svegliato, cosa fare intanto. |
| J6 | Un id di modello inventato (6 voci fallite «model not supported») | catalogo | ⚠️ | Il catalogo accetta qualunque id; l'errore arriva al primo job, col budget rilasciato. Non c'è una verifica al salvataggio. |
| J7 | Uso lo Studio dal telefono | tutto | ⚠️ | Cinquantaquattro media query, ma non verificato in questa passata: lo Storyboard su schermo stretto è da provare. |

---

## Cosa è stato corretto o costruito il 09/09

- **`/studio/nuovo` — l'ingresso unico a ricette** (`lib/studio/ricette.ts`, puro, 30 prove; `components/NuovoGuidato.tsx`). Dodici ricette in cinque famiglie; ognuna dice cosa serve, quante clip, quanto costa e cosa decide per te. Tre passi: che ad, il materiale, conferma → prova pilota. Il banner della home, la voce «Nuova ad» della navigazione e la tappa dell'onboarding portano qui.
- **Cosa manca si dice prima**: volto senza foto, copy assente, Claude scollegato sono blocchi risolvibili in pagina o con un link; motore scollegato e tetto a zero sono avvisi, e l'ad nasce lo stesso.
- **«Da dirigere» è un'azione**: il prossimo passo scrive le regie mancanti una alla volta; «Genera tutto» senza regie lo propone invece di fermarsi.
- **Il nome si cambia** dal breadcrumb del progetto.
- **Gli avatar senza foto** sono marcati e bloccati nel wizard dove lo stile vive sul volto.
- La mattina: **audio nativo solo dove si sente**, **Wan 2.6 Flash** per le clip silenziose, scelto da solo e dichiarato.

## Cosa manca, in ordine di quanto costa non averlo

1. **La consegna in un gesto** (G7, G8, G9): zip del pacchetto, «monta da solo» fuori dall'editor, notifica a MP4 pronto. È il tratto fra «tutte le clip» e «un file».
2. **Salva come ricetta** (H6): un'ad che ha funzionato diventa la ricetta del brand.
3. **La card scena per stato** (D11): i controlli del passo in corso in vista, il resto dietro «⋯».
4. **Lingua e stile dopo la creazione** (D9, H4): due azioni sul progetto che oggi non esistono.
5. **Il lip-sync che fallisce una volta su quattro** (F9): misurare InfiniTalk sulla recitazione prima di cambiare il default.
6. **Il telefono** (J7): una passata reale sullo Storyboard a 390 px.

## Come si rifà questo controllo

Gli scenari si rileggono sul codice, non sull'idea che se ne ha: per ogni riga la colonna «Dove» è il posto da aprire. I numeri di partenza si rileggono con la query degli stati in `studio_scenes` raggruppata per progetto (la stessa di `statoAd`), e i fallimenti da `studio_jobs.error`, `studio_scenes.error`, `studio_coda.errore`.
