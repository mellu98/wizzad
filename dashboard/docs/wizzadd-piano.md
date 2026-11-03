# wizzadd.ai — il gestionale delle creative

Il prodotto si chiama **wizzadd.ai**. Il nome nel codice resta quello di prima (chiavi, variabili d'ambiente come `JARVIS_SEZIONI_COMPLETE`, il nome del server MCP `jarvis`): rinominarli romperebbe sessioni salvate, configurazioni di Claude Desktop già incollate e deploy, e nessun utente li legge.

Questo documento è il piano intero: la tesi, il giro che il prodotto fa girare, cosa esiste già, il modello dei dati che manca, le fasi con il loro criterio di «fatto», il modello economico, le linee che non si passano e le decisioni che spettano al CEO. Ogni fase si costruisce con le regole di sempre: funzioni pure con le loro prove, niente valori calcolati in tabella, ogni scrittura riletta.

---

## 1. La tesi

Uno strumento che **genera** un'ad si replica in un fine settimana: è un prompt e una chiamata a un fornitore. Quello che non si replica è il posto dove vivono **tutte** le creative di un brand, le sue e quelle dei concorrenti che sta studiando, ognuna schedata, divisa per uso, con la storia di **quale pezzo ha funzionato e con quanta spesa dietro**. Lì si lavora tutti i giorni, lì sta il materiale pagato, lì sta la memoria.

wizzadd.ai diventa quel posto: un **gestionale delle creative**. Si paga per due cose che crescono insieme all'uso:

- **l'archivio** — il girato del brand, i riferimenti dei concorrenti, le versioni, tenuti nel cloud, classificati e cercabili;
- **la produzione** — le varianti fatte con l'AI e con quello che c'è già, in autonomia, a crediti.

La generazione resta, ma non è più il prodotto: è una delle mani del gestionale.

## 2. Il giro

Il prodotto è un ciclo, e ogni fase del piano ne chiude un pezzo:

```
STUDIA            →  ARCHIVIA         →  COMPONI          →  LANCIA           →  IMPARA
le ads dei           tutto in            le varianti         con un codice       quale pezzo
concorrenti che      cartelle, con       dai moduli: gancio  per variante        ha vinto, e il
girano da più        la scheda e la      × corpo × chiusura, che torna           giro dopo parte
tempo, smontate      storia d'uso        si genera solo      indietro coi        dai vincenti
                                         quello che manca    numeri
```

Ogni giro lascia nell'archivio due cose che nessun concorrente può copiare: **materiale nuovo** e **un fatto in più su cosa funziona per quel brand**.

## 3. Cosa esiste già

Più della metà dei mattoni c'è. Il lavoro del piano è soprattutto **collegarli**, non riscriverli.

| Pezzo del giro | Cosa c'è | Dove |
|---|---|---|
| Studia | Brandtracker: ads dei concorrenti incollate o caricate, longevità dagli avvistamenti e da Meta, arena diretti/indiretti/varco | `lib/studio/brandtracker.ts`, `reftracker-conti.ts`, `/studio/brandtracker` |
| Studia | Video dei concorrenti trascritti e letti: gancio, angolo, consapevolezza, beat, prove, obiezioni, «per noi» | `lib/studio/brandtracker-video.ts`, `studio-concorrenti.ts` |
| Studia → Componi | Riadatta (il ponte: si porta la ragione, non le parole) e Rifalla col tuo girato (stesse inquadrature, girato nostro, voce nostra) | `lib/studio/riadatta.ts`, `rifacimento.ts`, `/studio/doppia` |
| Archivia | Libreria: classificazione automatica (fotogrammi + trascrizione), cartelle calcolate, schede, diritti, `CLP-…`, dove è stata usata | `lib/studio/libreria.ts`, `cartelle-libreria.ts`, `classifica-clip.ts`, `v_media_usi` |
| Archivia | Archivio file su Supabase o S3 da una porta sola, percorsi non indovinabili | `lib/archivio.ts` |
| Archivia | Il pacchetto per chi compra il brand | `/api/studio/libreria?pacchetto=1` |
| Componi | Varianti di copione con riuso delle clip (uguale / ritocco / cambiata) | `lib/studio/variante.ts` |
| Componi | Versioni di montaggio, montatore AI, «Monta da solo», buchi di voce, sottotitoli dalle parole vere | `lib/studio/montaggio.ts`, `montaggio-ai.ts`, `silenzi.ts` |
| Componi | Riuso dalla libreria prima di generare | `pianoLibreria`, `libreria-riuso.ts` |
| Componi | Voce del brand (ElevenLabs), b-roll, statiche in lotto, native con 4 ganci × 2 narratori | `lib/voce/`, `broll.ts`, `statiche.ts`, `native-lettera.ts` |
| Lancia | Il filo verso Meta: «J66 · …» nel nome dell'inserzione | `lib/studio/meta-legame.ts` |
| Lancia | Render dell'MP4 (worker su GitHub Actions) | `.github/workflows/render-worker.yml` |
| Impara | Insights per inserzione e verdetto statistico (attesa / scala / tieni / modifica / stacca) | `lib/ads/meta-sync.ts`, `lib/ads/verdict.ts` — **chiusi dal perimetro** |
| Soldi | Crediti, rubinetto settimanale, piani in tabella, Whop | `credit_ledger`, `billing_plans`, `lib/erogazione-conti.ts` |

Quello che **manca** sta in sei buchi, e sono le fasi di questo piano:

1. l'archivio non sa **quanto pesa**: nessun file ha la sua dimensione, nessun piano ha uno spazio incluso, e la libreria mostra gli originali (la banda è il costo vero, non lo spazio);
2. lo swipe dei concorrenti e il rifacimento sono **due pagine**, non un gesto;
3. una variante è **un'ad intera rifatta**, non una combinazione di pezzi: non esiste il «modulo» (gancio, corpo, chiusura) come cosa che si scambia;
4. i numeri delle inserzioni **non tornano nello Studio** (perimetro chiuso) e non contengono le metriche video (quanti superano i 3 secondi, quanti arrivano in fondo);
5. nessuno dice **quale pezzo ha vinto**: il verdetto guarda l'inserzione, non il gancio dentro l'inserzione;
6. il giro dopo **non parte dai vincenti**: va ricomposto a mano.

## 4. Le linee che non si passano

Vengono prima delle fasi perché decidono cosa le fasi possono fare.

- **I file dei concorrenti non vanno in onda.** Dalle ads che performano si prende tutto quello che si impara — copione, struttura, ordine delle inquadrature, ritmo, gancio, angolo, durata — e si **rifà** col girato del brand o generato, con la voce del brand. Il loro video e la loro voce restano materiale di studio (`diritti = solo_studio`): stanno nell'archivio, si guardano, si smontano, ma i filtri dei piani di montaggio li escludono per costruzione. Il motivo non è di stile: un'inserzione con il girato di un altro si prende una segnalazione di proprietà intellettuale, Meta la spegne, e alla seconda può chiudere l'account pubblicitario. E una voce clonata da quella di un'altra persona non si fa, punto.
- **Niente scraping.** Le ads altrui entrano dall'archivio ufficiale di Meta (API o link), da un link pubblico (TikTok, YouTube) o caricate da chi le ha registrate. Lo scraping viola i termini, e un gestionale che vive su un accesso rubato muore il giorno che lo chiudono.
- **Proporre, non applicare, quando si spende.** Il sistema compone, stima e propone le varianti; generazione e render partono dalla conferma, col prezzo scritto sul bottone. Un giro che spende da solo su un segnale statistico debole brucia budget.
- **Il vincitore non si scrive: si ricalcola.** Come il verdetto. Un vincitore salvato è un vincitore scaduto.
- **Pochi dati, nessun vincitore.** Sotto la soglia di spesa o di impression la risposta è «non si sa ancora», non un'opinione.
- **L'uscita resta.** Il pacchetto per chi compra il brand non si toglie: chi può portarsi via tutto si fida a mettere tutto. Il fossato è il valore dell'archivio ordinato e della sua storia, non un ostaggio.

## 5. Il modello dei dati

Quattro cose nuove, e ognuna si appoggia a una che esiste.

### 5.1 Il peso dell'archivio

- `studio_assets.bytes` (bigint): la dimensione del file, **misurata**, mai stimata. Si scrive dove il file nasce o arriva: alla fine di un caricamento (HEAD sul file appena messo), alla consegna di una generazione (`concludiJob` lo scarica già), al travaso su S3. I file di prima si misurano con uno script che fa HEAD riga per riga e dichiara quanti non ha potuto misurare.
- `studio_assets.anteprima_url` e `poster_url`: una copia leggera (480p, pochi secondi di buffer) e un fotogramma. La griglia mostra il poster, il passaggio del mouse suona l'anteprima, l'originale si scarica solo per il render e per il download. Senza, sfogliare seicento clip significa scaricare gigabyte, e la banda costa più dello spazio.
- `v_archivio_brand`: GB per brand, divisi per origine (caricato, generato, riferimento) e per stato (in uso, archiviato, scartato). È una view: un totale scritto diverge al primo file cancellato.
- `billing_plans.gb_inclusi`: lo spazio del piano, in tabella come i prezzi.

### 5.2 Il riferimento che diventa lavoro

`ref_ads` resta la casa delle ads dei concorrenti. Si aggiunge quello che il rifacimento già calcola, così si calcola una volta sola:

- `ref_ads.inquadrature` (jsonb): i tagli trovati da `tagliDaDifferenze` + `affinaTagli`, con la lettura di ogni inquadratura (`normalizzaLetture`);
- il collegamento all'ad nostra che ne è nata: `studio_projects.da_riferimento` (id di `ref_ads`), così dal riferimento si vede cosa ne abbiamo fatto, e dall'ad da dove viene.

### 5.3 Il modulo e la matrice

Un'ad diventa una sequenza di **posti**, e ogni posto ha più **opzioni**:

| posto | cosa ci va | da dove arriva |
|---|---|---|
| `gancio` | i primi 2-3 secondi | libreria, ganci nuovi dall'AI (banco angoli, ganci dei concorrenti riscritti), clip generate |
| `corpo` | problema → meccanismo → prova | il montaggio dell'ad di partenza |
| `prova` (opzionale) | testimonianza, dimostrazione, b-roll di prova | libreria |
| `chiusura` | offerta e invito | libreria, varianti di copy |
| `voce` | la presa fuori campo, se c'è | ElevenLabs: stessa battuta, voce o tono diversi |

- `studio_matrici`: una per ad di partenza — il brand, il progetto, i posti con le loro opzioni (riferimenti a scene, segmenti di montaggio o asset della libreria). È il piano della prova, scritto da una persona o proposto dall'AI.
- `studio_varianti`: una riga per combinazione scelta — `codice` (`G2-C1-K3`: gancio 2, corpo 1, chiusura 3), il montaggio che ne nasce, lo stato (`bozza`, `montata`, `renderizzata`, `in_onda`, `spenta`), l'MP4. Una variante **è un montaggio**, non un progetto nuovo: le clip sono le stesse, già pagate, e rimontarle costa zero.

Le regole stanno in un file puro, `lib/studio/matrice.ts`, con le prove:

- **non si fanno tutte le combinazioni.** Tre ganci per tre corpi per tre chiusure sono ventisette inserzioni, e nessun budget le legge. Si cambia **un posto per volta** a partire da una base (tre ganci sulla stessa base = tre varianti), che è anche l'unico modo per sapere cosa ha fatto la differenza;
- **il conto si vede prima**: quante varianti, quante usano solo materiale esistente (costo zero), quanti moduli vanno generati e a che prezzo;
- **due varianti uguali non esistono**: una combinazione già in onda non si rilancia, si legge;
- **il codice si scrive nel nome dell'inserzione** e non cambia mai: è l'unico filo che riporta i numeri al modulo.

### 5.4 I numeri della creativa

- `meta_insights_daily` prende le metriche video: visualizzazioni da 3 secondi, ThruPlay, quartili 25/50/75/100. Con queste nascono le due metriche che giudicano una creativa e non un pubblico: **tasso di aggancio** (3 secondi / impression) e **tasso di tenuta** (ThruPlay / 3 secondi).
- `meta-legame.ts` legge anche il codice della variante: «J66·G2-C1-K3 · …» lega l'inserzione all'ad 66 **e** alla sua combinazione.
- `v_variante_giorno`: numeri per variante, dalle inserzioni legate.
- `v_modulo_risultati`: numeri per **modulo**, sommati su tutte le varianti che lo contengono — è qui che si vede che il gancio 2 aggancia di più con qualunque corpo.
- `lib/studio/vincenti.ts` (**puro**): chi vince e con che sicurezza. Il tasso di aggancio è una proporzione su migliaia di impression, e si confronta con un intervallo (Wilson), non a occhio; il costo per acquisto è un evento raro, e si giudica con la stessa regola di Poisson di `verdict.ts`. Sotto la soglia, `non_si_sa`.

## 6. Le fasi

Ogni fase ha l'obiettivo, cosa si costruisce, quando è fatta (misurabile) e da cosa dipende. La dimensione è relativa: S pochi giorni, M una o due settimane, L di più.

### Fase 1 — fatta: la libreria in cartelle

Il marchio, la navigazione per pilastri, le cartelle calcolate, il pacchetto per chi compra, il caricamento senza tetto. Vedi la storia in `CLAUDE.md` (Libreria, cartelle, classificazione).

### Fase 2 — L'archivio che si paga · M

**Obiettivo.** Ogni brand sa quanto spazio usa e quanto ne ha; la libreria si sfoglia senza scaricare gli originali; i file grandi del girato vero entrano senza rompersi.

**Si costruisce.**
- migration: `studio_assets.bytes`, `anteprima_url`, `poster_url`; `billing_plans.gb_inclusi`; view `v_archivio_brand`;
- `lib/archivio.ts`: `esiste()` restituisce anche la dimensione; la firma del caricamento controlla lo spazio **prima** (come `prenota()` col budget) e rifiuta dicendo quanto manca e quale piano lo alza (`piani-upgrade.ts`);
- caricamento a pezzi (multipart) su S3 per i file sopra i 100 MB: un girato da un creator pesa anche 2 GB, e un PUT solo si perde a metà;
- il **worker di servizio** (lo stesso runner del render) produce poster e anteprima per ogni video nuovo e per quelli di prima, a gruppi; la riga dice se l'anteprima c'è;
- S3 diventa la destinazione di default per i brand nuovi; il travaso porta su S3 i file di prima, misurandoli;
- pagina **Spazio** nelle impostazioni: quanto usi, diviso per origine, i dieci file più pesanti, cosa si libera archiviando le scartate.

**Fatta quando.** Il 100% dei file ha `bytes` o un motivo scritto per cui non ce l'ha; la griglia della libreria carica solo poster e anteprime (misurato dal browser: nessun originale scaricato sfogliando); un caricamento oltre lo spazio viene fermato prima di partire, col messaggio; un file da 2 GB entra e si rilegge.

**Prove.** `prova-archivio.ts` (dimensioni, quota), `prova-spazio.ts` (conto dello spazio, cosa si libera).

### Fase 3 — Dallo swipe all'ad nostra in un gesto · M

**Obiettivo.** Da un'ad di un concorrente che regge da settimane a una nostra versione pronta da montare, senza cambiare pagina e senza toccare i suoi file.

**Si costruisce.**
- sulla card di ogni ad del Brandtracker, tre bottoni: **Rifalla col nostro girato** (il percorso di `/studio/doppia` già fatto, aperto sul riferimento), **Prendi il gancio** (il suo gancio riscritto per noi con `riadatta` → diventa un'opzione del posto `gancio` di una matrice), **Riadatta il copione** (testo → nuova ad);
- `ref_ads.inquadrature` calcolata una volta e riusata da tutti e tre;
- la **bacheca degli swipe**: i riferimenti ordinati per quanto sono provati (giorni in onda, misurati), filtrabili per angolo, formato, consapevolezza, relazione; con «cosa ne abbiamo fatto» accanto a ognuno (`da_riferimento`);
- i riferimenti restano in libreria nella cartella **Riferimenti — non pubblicabili**, contano nello spazio, e i filtri di `pianoLibreria` li escludono come oggi.

**Fatta quando.** Da un'ad del Brandtracker si arriva a un progetto nostro con le stesse inquadrature e il nostro girato in un clic più le conferme di spesa; nessun file del concorrente compare in un montaggio (prova: un riferimento scelto a mano viene rifiutato dal filtro).

**Dipende da.** Niente di nuovo: collega Brandtracker, Riadatta e Rifalla.

### Fase 4 — La matrice delle varianti · L

**Obiettivo.** Da un'ad base escono le varianti da testare, cambiando un posto per volta, con il conto prima e il materiale riusato dove c'è.

**Si costruisce.**
- migration: `studio_matrici`, `studio_varianti`; `lib/studio/matrice.ts` puro (posti, opzioni, combinazioni ammesse, codici, conto);
- l'editor della matrice dentro l'ad: i posti in colonna, le opzioni in riga, ognuna con anteprima e provenienza (libreria · generata · da un concorrente riscritto);
- **riempire i buchi con l'AI**: ganci nuovi dal banco angoli e dai ganci dei concorrenti (testo → clip con lo stesso volto e la stessa voce), voce fuori campo con un altro tono, chiusure con un'altra offerta — sempre passando da `pianoLibreria` prima di generare;
- il montaggio di ogni variante nasce dal montaggio della base sostituendo un posto (`montaggio.ts` già sa tagliare e coprire); render in lotto dal worker, con un MP4 per variante;
- il **nome dell'inserzione** pronto da copiare per ogni variante, col codice.

**Fatta quando.** Da un'ad montata si creano tre varianti di gancio in meno di cinque minuti; quelle fatte solo di materiale esistente costano zero crediti; ogni MP4 si rilegge nell'archivio; i codici sono unici per ad.

**Prove.** `prova-matrice.ts`: una base con tre ganci dà tre varianti, non nove; una combinazione duplicata viene rifiutata; il conto separa riuso e generazione.

### Fase 5 — I numeri tornano alla creativa · M

**Obiettivo.** Ogni variante e ogni modulo ha i suoi numeri dentro lo Studio: spesa, impression, tasso di aggancio, tasso di tenuta, CTR, CPM, acquisti dichiarati da Meta.

**Si costruisce.**
- `meta-sync.ts` chiede anche le metriche video; migration con le colonne nuove;
- `meta-legame.ts` legge il codice di variante; view `v_variante_giorno`, `v_modulo_risultati`;
- una **stanza nuova del perimetro**, «Performance creative»: legge solo numeri di inserzione (spesa, impression, metriche video, click, acquisti dichiarati da Meta). Ordini, clienti, margini, esiti COD e P&L restano chiusi come oggi;
- la tab **In onda** in ogni ad: le varianti con i loro numeri, e il verdetto per inserzione già esistente.

**Fatta quando.** Un'inserzione caricata col nome giusto compare sotto la sua variante entro il sync successivo; il tasso di aggancio letto nello Studio coincide con quello di Ads Manager sugli stessi giorni (controllo a campione su tre inserzioni); un tenant solo-Studio non legge una riga di `orders` (audit-tenant a zero, prova del perimetro).

**Dipende da.** La **decisione 1** (sotto) e il connettore Meta del brand.

### Fase 6 — Il giro che parte dai vincenti · M

**Obiettivo.** Quando un modulo vince con dati sufficienti, il sistema propone il giro dopo: si tiene il vincente, si sostituisce il perdente con opzioni nuove.

**Si costruisce.**
- `lib/studio/vincenti.ts` puro, con le prove: confronto di proporzioni (aggancio, tenuta) e di costi per acquisto, soglie minime, `non_si_sa` sotto soglia;
- il pannello **Cosa ha funzionato** nella matrice: per ogni posto, chi vince, di quanto, con che sicurezza, e su quanta spesa;
- **Prossimo giro**: una nuova matrice con il vincente fisso e tre opzioni nuove nel posto che si testa (dal banco angoli, dai concorrenti, dall'AI). Proposta, non applicata: il conto prima, la generazione dopo la conferma;
- i moduli vincenti salgono in libreria con l'etichetta e i loro numeri (`v_modulo_risultati`): la libreria non dice più solo «cos'è», dice anche «come è andato».

**Fatta quando.** Su una matrice con dati sufficienti il sistema indica il vincente con l'intervallo scritto accanto, e sotto soglia dice «non si sa ancora»; il prossimo giro si crea in un clic più la conferma di spesa.

**Prove.** `prova-vincenti.ts`: due ganci con tassi vicini e poche impression → `non_si_sa`; stessi tassi con impression dieci volte maggiori → vince il migliore; zero acquisti sotto `k × CPA_target` → nessun verdetto sul costo.

### Fase 7 — Il team: brief, editor, creator · L

Quello che il piano precedente chiamava fasi 3 e 4, ora appoggiato alla matrice:

- **Brief** dal posto che manca: «servono tre ganci per la matrice 12, angolo X, niente Y», scritto dall'AI dalla Bibbia e dai vincenti, corretto da una persona, condiviso con un link a token;
- **Lavori**: brief → consegnato → in revisione → approvato. La consegna è un caricamento che entra in libreria, si classifica da solo e diventa un'opzione della matrice;
- **revisione a timecode**, **ruoli** `editor` e `creator` con la stessa architettura di `coach` e `ospite`;
- **diritti d'uso** sulla consegna (durata della licenza, canali, whitelisting) accanto a `diritti`: una clip con la licenza scaduta esce dai piani di montaggio da sola.

### Fase 8 — Pubblicare su Meta da qui · L, dopo

Caricare le varianti direttamente come inserzioni (Marketing API: video, creatività, inserzione nell'adset scelto, nome col codice). Toglie l'errore umano dal nome — che è il filo di tutto — ma chiede i permessi di gestione delle inserzioni e la revisione dell'app da parte di Meta. Finché non c'è, il nome da copiare e un controllo che segnala le inserzioni del brand **senza codice** (cioè numeri che non torneranno mai a un modulo).

### Fase 9 — Il network · L, dopo

Invariata rispetto al piano precedente: il creator che lavora per più brand è l'unica entità che attraversa il confine fra tenant, e va progettato prima di scrivere una riga (profilo suo, brief pubblicati del brand, consegne del brand che le ha pagate).

## 7. Il modello economico

### Cosa paga il cliente

| Voce | Cosa compra | Dove sta |
|---|---|---|
| Piano | l'accesso, i posti del team, **lo spazio incluso** | `billing_plans` (+ `gb_inclusi`) |
| Spazio in più | GB oltre il piano, a fasce | `billing_plans` o un pacchetto Whop dedicato |
| Crediti | generazione: immagini, clip, ganci nuovi, voci | `credit_ledger`, rubinetto, pacchetti |

### Cosa costa a noi, e dove sta il margine

- **Lo spazio costa poco**: su S3 l'ordine di grandezza è due centesimi di dollaro al GB al mese (da rileggere sul listino AWS il giorno in cui si fissa il prezzo). Un brand con seicento clip generate e duecento girati veri sta sui 50-80 GB: un paio di dollari al mese.
- **La banda costa di più**: ogni GB guardato o scaricato si paga, intorno agli otto-nove centesimi di dollaro (stesso avviso: da rileggere sul listino). Per questo la fase 2 mette le anteprime prima della quota: senza, il costo cresce con l'uso e non con lo spazio, e nessuna fascia lo regge.
- **La generazione** resta il costo vero (KIE, ElevenLabs, Claude) ed è già misurata voce per voce (`/admin/costi`, `v_costo_output`).

La conseguenza per il prezzo: lo spazio **non si vende come spazio** — un cliente lo confronta con i 2 TB di Google Drive e perde. Si vende come **archivio**: classificato, cercabile, con la storia di cosa ha funzionato. Il GB è il modo di misurarlo e di far crescere il prezzo con l'uso, e il margine sullo spazio è alto proprio perché il costo è basso.

### Il fossato

Le funzioni si copiano; tre cose no, e crescono da sole a ogni giro:

1. **la storia dei moduli** — quale gancio ha vinto, con quanta spesa, contro cosa. Si accumula solo lanciando, e un concorrente partirebbe da zero;
2. **l'archivio ordinato** — centinaia di file già schedati, divisi, con i diritti scritti. Rifarlo altrove costa settimane;
3. **il lavoro del team dentro** — brief, consegne, revisioni.

## 8. Le decisioni del CEO

1. **Aprire la stanza «Performance creative».** Il perimetro chiuso esiste per proteggere ordini, clienti, margini, esiti di consegna. I numeri di un'inserzione (spesa, impression, metriche video, click, acquisti dichiarati da Meta) non sono nessuno di quelli, e senza di loro il gestionale non sa mai cosa ha funzionato. La proposta è una stanza sola, in `DENTRO`, che legge solo `meta_insights_daily` e `meta_entities` del brand: il resto resta `FUORI`. **Serve un sì esplicito.**
2. **Lo spazio nei piani.** Quanti GB in ogni piano e quanto costa la fascia in più. La fase 2 si costruisce con i numeri in tabella, quindi si possono cambiare senza deploy — ma il primo valore va deciso.
3. **S3 come casa dei file.** Da subito per i brand nuovi, e travaso dei file di prima. Servono le quattro variabili `ARCHIVIO_S3_*` su Vercel.
4. **Pubblicare su Meta da qui (fase 8).** Sì o no, e quando: chiede la revisione dell'app.
5. **Chi paga i creator (fase 7).** Se passa da wizzadd.ai, come i crediti, o resta fra brand e creator. Cambia se servono Whop e un registro dei pagamenti.

## 9. L'ordine

```
Fase 2  archivio che si paga ─┐
Fase 3  swipe → ad nostra  ───┼─→ Fase 4  matrice ─→ Fase 6  giro dai vincenti
                              │                          ↑
decisione 1 ──────────────────┴─→ Fase 5  numeri ────────┘
                                                    Fase 7  team · Fase 8  Meta · Fase 9  network
```

Le fasi 2 e 3 partono subito e non dipendono da nessuna decisione aperta tranne il prezzo dello spazio, che si può cambiare dopo. La 4 si costruisce senza i numeri di Meta: le varianti si lanciano col nome giusto e i numeri arrivano quando la 5 apre la stanza. La 6 ha senso solo con 4 e 5 insieme.

## 10. Come si capisce se funziona

Numeri del prodotto, letti dalle tabelle, non dichiarati:

- **file schedati**: quota della libreria con tipologia e parlato decisi (oggi la «Da classificare» si conta già);
- **riuso**: clip montate che esistevano già / clip montate in totale — è la misura del «si genera solo quello che manca»;
- **costo per variante**: crediti spesi per variante lanciata, dalla matrice;
- **tempo dallo swipe all'ad**: dalla riga in `ref_ads` al progetto con `da_riferimento`;
- **inserzioni con codice**: quante inserzioni del brand portano il codice di una variante — sotto il 90% il giro perde la memoria;
- **giri chiusi**: matrici con un vincente dichiarato e un giro successivo creato.
