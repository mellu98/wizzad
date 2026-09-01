# Framework «ad nativa lunga» — cosa è stato adattato, e perché

Skill versionata in `hermes_skills` (`name = 'ad-nativa'`, versione 1). Il corpo
sta lì, non qui: questo documento spiega **cosa è stato cambiato** rispetto al
metodo di partenza e **perché**, che è la parte che si perde rileggendo la
skill fra sei mesi.

La matematica sta in `lib/studio/nativa.ts` — **funzione pura**, 98 prove in
`scripts/prova-nativa.ts`.

---

## Il formato

Un testo lungo (1.000–1.300 parole) in prima persona, sopra un'immagine nativa,
che nel feed si legge come un post e non come un'ad. La sequenza — smonta
un'ad che gira, diagnostica lo stadio del mercato, trova cinque desideri,
bloccane uno, poi scrivi — non è una raccomandazione: scrivere per primo è il
motivo per cui quasi tutte falliscono, perché tutto quello che viene dopo
eredita il desiderio che l'angolo ha servito, e si finisce per testare una cosa
che non è stata scelta.

---

## La tesi: metà del metodo non è lavoro da modello

Il prompt di controllo del metodo di origine chiede a un modello **dodici**
verifiche. Sei sono deterministiche:

| Verifica | Come si fa davvero |
|---|---|
| Segnala ogni paragrafo più lungo di 3 righe | si contano le righe fra due righe vuote |
| Ogni frase sulla sua riga | si contano le frasi di una riga |
| Numeri in cifre, mai a lettere | si cerca in un elenco |
| Niente trattini lunghi | è un carattere |
| 1.000–1.300 parole | si contano |
| Titolo Meta sotto i 30 caratteri | `.length` |

Un modello a cui si chiede «segnala ogni paragrafo più lungo di 3 righe» ogni
tanto ne salta uno. E un controllo che **qualche volta** lascia passare un'ad
sbagliata è peggio di nessun controllo, perché intanto ci si è fidati.

Quindi quella metà è codice: costa zero, si rilegge riga per riga, dà sempre la
stessa risposta. L'altra metà — se una frase suona scritta o parlata, se il
meccanismo della soluzione risponde a quello del problema o cambia discorso,
dove si sente la maschera, quale affermazione non ha una prova attaccata —
resta al modello, che è l'unico che la sa fare. La skill dice esplicitamente di
**non rifare a mano** i controlli meccanici e di non contraddirli.

---

## Sei cose adattate, e nessuna è di stile

### 1. TrendTrack non è integrato, e non lo sarà

Il metodo apre chiedendo di tirare fuori da TrendTrack l'ad del competitor che
gira da più tempo. Questo progetto ha già preso posizione sul punto, due volte
(Brandtracker e Clipping): **le librerie ads non hanno un accesso pubblico
lecito per le inserzioni commerciali**, e i servizi che le raccolgono lo fanno
violando i termini.

Il lavoro però serve, ed esiste già: l'ad si **incolla** nel Brandtracker
(Ctrl+V con una schermata) e `v_ref_ad_longevita` dà lo stesso segnale che si
andava a cercare — **da quanto gira** — che è l'unico che conti, perché nessuno
tiene in aria per sei settimane un'ad che non paga.

### 2. Lo smontaggio dell'ad avversaria era già pagato

`leggiRiferimento()` guarda già l'immagine di un'ad e ne restituisce la
struttura, e la conserva in `ref_letture` (per le ads tracciate) e in
`studio_assets.meta.struttura` (per tutte le altre). È la chiamata cara, la sola
che guarda l'immagine.

La skill quindi **riusa quella lettura** invece di ripagarla: è la stessa regola
già scritta per il lotto di statiche, dove la struttura si legge una volta per
riferimento e si riusa su venti generazioni.

### 3. Il budget non è «100 al giorno»

Il metodo prescrive un minimo fisso giornaliero. Un numero fisso è sbagliato in
tutte e due le direzioni: su un prodotto da 30 € di CPA target è spreco, su uno
da 90 € non basta a leggere niente.

La domanda vera è *quanto va speso prima che «zero ordini» significhi qualcosa*,
e questo sistema ha già la risposta, nel Control Tower: le conversioni sono
eventi rari, quindi a `k × CPA_target` di spesa senza un solo ordine la
probabilità di sbagliare a spegnere è `e^(−k)`. A 2× è il 13,5%.

`spesaPerLeggere()` usa quel conto, e il `k` è `margin_targets.kill_multiple`
del brand — non una costante scritta nel file. Se il CEO lo alza a tre, il
lancio diventa più prudente da solo. Senza CPA target la funzione restituisce
`null` e il piano lo **dichiara**, invece di stimare: un numero inventato con
un simbolo dell'euro davanti è peggio di un buco dichiarato.

### 4. Il pareggio è il muro, non l'obiettivo

Il metodo dice: sali del 20% quando sei sopra il ROAS di pareggio. Ma il
pareggio è il punto in cui non si guadagna niente, e scalare lì significa
comprare volume a margine zero. Il sistema distingue già le due soglie
(`CPA_breakeven` e `CPA_target`) e `valutaAd()` giudica sul **target**.

Quindi: **il verdetto non viene rifatto qui**. `passoBudget()` traduce soltanto
in un passo il verdetto che il Control Tower ha già emesso. Due strade verso la
stessa decisione sono due decisioni diverse il giorno in cui una delle due non
viene aggiornata.

### 5. Il CBO non divide il budget in tre

Il metodo dice «un CBO, tre ad set, un desiderio per ad set». Il CBO però
sposta il budget dove vede risposta: l'ad set che ne riceve meno è quello che
resta illeggibile più a lungo, **e può essere il vincitore**. Il conto dei
giorni di `pianoLancio()` è quindi un pavimento calcolato come se il budget si
dividesse in parti uguali, e l'avviso lo dice sempre — perché è il modo in cui
questo lancio può mentire senza che si veda.

### 6. La prova a coppie sui desideri è semantica, e si dichiara

«Voglio dormire meglio» e «voglio più energia» sono lo stesso desiderio con due
cappelli, e **non condividono una parola**: nessun confronto di token li
accoppierà mai. `desideriGemelli()` prende solo la metà a buon mercato — lo
stesso desiderio consegnato due volte con le parole girate, che a leggerlo di
fretta sembra due — e il codice lo dichiara. Il test vero resta al modello.

Vendere un controllo semantico che è un controllo testuale sarebbe stata la
cosa peggiore: chi lo usa smette di fare a mano il test che il codice dice di
aver fatto.

---

## Cosa il codice si rifiuta di far passare

`ferma` significa che l'ad non si pubblica così; `avvisa` significa guardalo,
potrebbe essere voluto. La differenza non è di tono: un rilievo che ferma deve
essere uno di cui non esiste il caso legittimo, o si impara a ignorarli tutti.

| Rilievo | Gravità | Perché |
|---|---|---|
| Punto interrogativo nell'hook | ferma | Una domanda retorica si annuncia come pubblicità; un fatto non finito di spiegare no |
| Marca o prodotto nell'hook | ferma | Arrivano tardi, e nominati a qualcuno dentro la storia |
| Due frasi sulla stessa riga | ferma | È la regola che tiene il pollice in movimento |
| Numero a lettere a metà frase | ferma | Chi digita col pollice scrive 24; è il tell più rapido di «scritto invece che raccontato» |
| Trattino lungo | ferma | Si scrive con la virgola |
| Disclaimer nel racconto | ferma | Chi racconta a un'amica non allega le condizioni d'uso |
| Titolo Meta sopra i 30 caratteri | ferma | Si taglia sul feed mobile |
| Parole fuori dalla banda (o dallo scarto del riferimento) | avvisa/ferma | Ferma solo quando è fuori scala |
| Blocco più alto di 3 righe | avvisa | Un muro è dove smettono di leggere |
| Più di una parola in maiuscolo | avvisa | L'enfasi è razionata |
| Percentuale | avvisa | I numeri di quest'ad sono durate |
| Prezzo o CTA dura **in chiusura** | avvisa | «solo oggi» dentro la storia è una frase, in fondo è una CTA |
| Prima riga oltre 20 parole | avvisa | Sopra, la rilevanza non arriva nel primo respiro |

---

## Le trappole trovate provandolo, non ragionandoci

Le prove girano su copy vero — l'esempio svolto del metodo, l'ad del lenzuolo
grounding. Provare i controlli su materiale reale è l'unico modo per vedere i
falsi positivi, e ne sono usciti tre:

1. **«3.20» non sono due frasi.** In questo formato l'ora c'è sempre («mi
   sveglio alle 3.20»), e uno splitter ingenuo la conta come fine frase. Ogni
   riga con un orario o un decimale sarebbe stata segnalata. `frasi()` protegge
   il punto fra due cifre prima di spezzare.
2. **«sei stanca» non è un numero.** In italiano `sei` è anche un verbo e
   `un`/`uno`/`una` sono articoli; in inglese `one` è un pronome. Sono fuori
   dall'elenco di proposito: si perde qualche caso vero per non produrne cento
   falsi, perché un controllo che grida sempre smette di essere guardato.
3. **`129 €` è un prezzo quanto `$129`.** Il controllo guardava solo il simbolo
   *prima* del numero, cioè l'ordine inglese, e lasciava passare ogni prezzo
   scritto come lo scrive un italiano. Trovato dalla prova, non dalla lettura.

Una quarta è di forma: il controllo dei muri **non si applica** a un testo che
non usa righe vuote da nessuna parte. Lì la convenzione di quel documento è
un'altra, e il controllo direbbe soltanto che l'ad è lunga.

---

## Dove NON è stato messo

**Non nel catalogo dei flow** (`lib/studio/flows.ts`). Quelle 63 sezioni
descrivono scene video: portano `clip` e `durata`, e vengono applicate
generando fotogrammi. I 7 beat dell'ad nativa (hook, lead, scoperta del
prodotto, meccanismo del problema, meccanismo della soluzione, risultati,
chiusura morbida) sono beat di **testo scritto**: metterli lì avrebbe prodotto
un flow che, applicato, genera clip per un'ad che non ha clip.

**Non in `/studio/framework`**, per la stessa ragione: quella pagina espone i
flow video.

Quello che invece riusa: il **Brandtracker** per l'ad di partenza, `/studio/statiche`
per l'immagine nativa, `soglie_cpa` e `ads_verdetti` per i numeri del lancio, la
Bibbia per le parole del cliente e `compliance-check` per le affermazioni.

---

## L'immagine nativa

Deve sembrare una foto vera, non una grafica, o smentisce un testo che si finge
un post. Si produce dal lotto di statiche, che parte da un riferimento.

Una regola che vale la pena scrivere: **un'immagine non si ripubblica
identica**. Copiata uno-a-uno è la foto di qualcun altro, e Meta riconosce i
duplicati. Si rifà con la stessa composizione, il nostro soggetto e il nostro
ambiente — che è esattamente cosa fa già `rifai` sugli asset.
