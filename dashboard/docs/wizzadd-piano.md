# wizzadd.ai — com'è fatto, e cosa viene dopo

Il prodotto si chiama **wizzadd.ai**. Il nome nel codice resta quello di prima (chiavi, variabili d'ambiente come `JARVIS_SEZIONI_COMPLETE`, il nome del server MCP `jarvis`): rinominarli romperebbe sessioni salvate, configurazioni di Claude Desktop già incollate e deploy, e nessun utente li legge.

## La tesi

Un e-commerce ha già centinaia di clip: girate dai creator, generate, montate, scartate. Il problema non è produrne altre. È **ritrovarle, capire a cosa servono e completarle** con quello che manca. wizzadd.ai sta in piedi su una libreria:

1. **si carica tutto**, e ogni file si classifica da solo (fotogrammi e trascrizione);
2. **si ordina per uso** in cartelle e sottocartelle, calcolate dalla scheda;
3. **si crea con quello che c'è**: le ads pescano dalla libreria (voce fuori campo, inserti, montaggio automatico), e si genera solo quello che manca;
4. **si consegna**: chi vende il brand passa l'archivio intero, già diviso, a chi lo compra, e chi lo compra ci lavora dentro.

## I pilastri, e dove stanno

| Pilastro | Cosa ci fai | Dove |
|---|---|---|
| Ogni giorno | Cosa vuoi fare, Le tue ads, Nuova ad, Assistente | `/studio/crea`, `/studio`, `/studio/nuovo`, `/studio/assistente` |
| Libreria | Il girato in cartelle, avatar, voce del brand, pacchetto per chi compra | `/studio/libreria`, `/studio/avatar`, `/studio/voce` |
| Crea | Statiche, native, traduzioni, framework, immagini | `/studio/statiche` … `/studio/genera` |
| Boost AI | Riadatta, trascrivi, voce, effetti, pulizia audio | `/studio/strumenti/*` |
| Studia | Le ads dei concorrenti, trascritte e lette insieme | `/studio/brandtracker` |
| Impostazioni | Come si gira qui, controllo, motori e budget, MCP | `/studio/preset` … |

Una lista sola, `lib/studio/nav.ts`, letta da sidebar, barra e rail.

## Fase 1 — fatta

- **Il marchio**: wizzadd.ai in ogni testo che si legge (titoli, sidebar, barra dello Studio, sito, prompt dei modelli).
- **La navigazione per pilastri**: LIBRERIA sale al secondo posto (era «il tuo materiale», in fondo), BOOST AI e STUDIA hanno un gruppo loro. Nella sidebar del piano Studio gli strumenti non c'erano proprio.
- **Le cartelle della libreria** (`lib/studio/cartelle-libreria.ts`, puro, prove in `scripts/prova-cartelle-libreria.ts`): talking head per chi appare, b-roll per luogo, prodotto per uso, prove e ads per angolo, immagini per origine, audio, «da classificare», riferimenti non pubblicabili, scartate. Calcolate, mai scritte: si corregge la scheda e la clip cambia cartella.
- **Il pacchetto per chi compra**: uno script (`node <file>.mjs`) che ricrea l'archivio in cartelle con `indice.csv` e `LEGGIMI.md`. Non uno zip: seicento clip sono gigabyte.
- **Caricamento senza tetto**: prima erano 12 file per volta. Chi fa l'exit carica tutto in un giro, con l'avanzamento scritto.
- **Un bug chiuso**: la pagina della libreria non leggeva le colonne della scheda, quindi quello che si scriveva nella «Scheda» spariva alla ricarica.

## Fase 2 — il boost di una creative

Il gesto: si apre una clip o un'ad della libreria e si chiede «rendila migliore». Le funzioni esistono già e vanno unite in un percorso solo:

- ganci alternativi sul copione (le varianti: si riusano le clip, si paga solo l'apertura);
- b-roll mancanti: `pianoLibreria` dice cosa c'è e cosa no, e si genera solo il resto;
- voce fuori campo nuova sulla stessa clip (ElevenLabs, flat);
- montaggio automatico («Monta da solo») e sottotitoli dalle parole vere.

Nessuna tabella nuova: è un ingresso sopra percorsi che esistono, come le casistiche.

## Fase 3 — il team: brief, editor, lavori

Quello che serve a un e-commerce che lavora con editor e creator esterni.

- **Content brief** (`brief`): obiettivo, angolo (dal banco della Bibbia), formato, durata, riferimenti presi dalla libreria e dal Brandtracker, cosa NON dire, scadenza. Lo scrive l'AI dalla Bibbia, lo corregge una persona. Si condivide con un link a token, come le procedure: chi lo riceve non entra nel resto del prodotto.
- **Lavori** (`lavori`): brief → in corso → consegnato → in revisione → approvato. La consegna è un upload che **entra in libreria** con la sua scheda (e si classifica da solo come ogni altro file), così il materiale del creator non vive in una cartella di Drive.
- **Revisione a timecode**: commenti sul secondo della clip, non in chat.
- **Ruoli**: `editor` e `creator` in `account_members`, con la stessa architettura di `coach` e `ospite` — un ruolo è la porta, un interruttore sulla persona è l'accesso, e il middleware li tiene dentro un elenco chiuso di rotte.

## Fase 4 — i creator

- **Anagrafica** (`creator`): nicchie, lingue, tariffe, esempi (dalla libreria), contatti.
- **Diritti d'uso** sulla consegna: durata della licenza, canali, whitelisting. Sta sulla riga di `studio_assets` accanto a `diritti`, perché è il file che si pubblica o no: una clip con la licenza scaduta deve uscire dai piani di montaggio da sola, come oggi una `solo_studio`.
- **Compensi** versionati come i contratti dei coach: un prezzo rinegoziato non riscrive quello che si doveva prima.

## Fase 5 — il network (stile Tribe)

Un creator che lavora per più brand è l'unica entità che **attraversa il confine fra tenant**. Tutto il sistema oggi filtra per `brand`, e l'audit pretende zero eccezioni non dichiarate. Il network va progettato prima di scrivere una riga:

- il profilo del creator è suo, non di un brand;
- i brief pubblicati sul network sono di un brand, e il creator li vede senza vedere altro di quel brand;
- le consegne restano del brand che le ha pagate.

È la stessa forma delle procedure condivise (un accesso a uno spazio, non alla piattaforma), portata a molti brand.

## Decisioni aperte

1. **Il dominio**: il sito e l'indirizzo email di contatto puntano ancora ai domini di prima. Il nome è cambiato, l'indirizzo no.
2. **Il perimetro**: oggi è aperto solo lo Studio (`lib/perimetro.ts`). Team e creator saranno rotte nuove, e una rotta nuova nasce chiusa: vanno aggiunte a `DENTRO` quando esistono.
3. **Chi paga i creator**: se passa da wizzadd.ai (come i crediti) o resta fra brand e creator. Cambia se servono Whop e un registro dei pagamenti.
