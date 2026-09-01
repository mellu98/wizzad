# Il tetto settimanale, il pool, e chi ha speso

Migrations `0142_tetto_settimanale_pool.sql` e `0143_tetto_piano_settimanale.sql`.
La matematica sta in `lib/crediti-prezzo.ts` — **funzione pura**, 51 prove in
`scripts/prova-crediti-prezzo.ts`.

---

## Perché il giornaliero non funzionava

Un tetto giornaliero limita la velocità con la granularità sbagliata per questo
lavoro: **un'ad si genera in un pomeriggio**.

- chi monta venti clip in un giorno sbatte contro il tetto a metà lavoro e deve
  tornare domani, con metà delle scene generate e metà no — il modo peggiore di
  lasciare un'ad;
- chi lavora due giorni al mese butta via 28 tetti su 30.

La settimana è la finestra su cui il lavoro si distribuisce davvero, ed è anche
quella su cui il rubinetto **già** erogava. Averne due diverse — una per il
limite di velocità, una per la quota erogata — era due verità sulla stessa
settimana.

### La settimana di chi

Non il lunedì del calendario. I cicli partono quando il cliente si abbona,
quindi «il lunedì di ognuno è un giorno diverso» — è la stessa ragione per cui
il cron dell'erogazione gira ogni giorno e non ogni lunedì. La finestra è
ancorata a `accounts.ciclo_iniziato_il`.

Chi un ciclo non ce l'ha — perché paga il fornitore con la propria chiave e il
rubinetto non lo riguarda — riceve una finestra **scorrevole** di 7 giorni. Le
due si comportano diversamente ed è voluto: la prima si azzera, la seconda
scivola. `v_settimana_brand.ancorata` dice quale delle due, così l'interfaccia
non deve indovinarlo.

### Cosa non è stato cancellato

`ai_budget.daily_cap` resta in tabella. Non è pigrizia: è la storia dei tetti in
vigore, e cancellarla renderebbe illeggibile perché in marzo un brand ha smesso
di generare. Non viene più applicata da nessuna parte, e il commento sulla
colonna lo dice.

`/api/studio/budget` continua ad accettare `daily_cap` da un client vecchio e
lo **traduce** (×7). Un campo che sparisce senza traduzione fa scrivere un
tetto a zero senza dirlo.

---

## Il rubinetto come pool

Per chi genera coi nostri crediti, **la quota della settimana È il pool**. Due
numeri diversi per la stessa cosa producevano il caso in cui il tetto dice sì e
il saldo dice no, con due messaggi d'errore che si contraddicono.

`v_pool_settimana` mette insieme i due vincoli e dichiara **quale morde**:

| Colonna | Cosa dice |
|---|---|
| `residuo_tetto` | quanto resta del tetto settimanale |
| `pool_erogato` | quanto resta della quota erogata dal rubinetto (scade) |
| `pool_comprato` | quanto resta dei crediti comprati (non scade) |
| `residuo` | il più stretto dei due vincoli: è quello vero |
| `morde` | `tetto` o `saldo` |

**`morde` è la colonna che rende utile il resto.** Dire «non puoi generare»
senza dire quale vincolo ha morso manda ad alzare il tetto chi doveva
ricaricare, e sono due bottoni in due pagine diverse. Il messaggio lo compone
`perche()` in `crediti-prezzo.ts`, che è puro: la stringa che il cliente legge
è provata.

### Il conto che ha rivelato il difetto

Il piano A eroga **15 € la prima settimana e 5 nelle altre**, e il tetto ne
permetteva **15 al giorno, cioè 105 alla settimana**. Il tetto non mordeva mai:
l'unico limite vero era il pool, e il numero scritto sul piano non faceva
niente. Da qui la 0143, che porta `billing_plans.tetto_ai` alla settimana.

---

## I due sconti, e perché restano separati

Su un pacchetto agiscono due sconti che non hanno niente in comune:

1. **lo sconto a volume**, dentro il rapporto prezzo/valore del pacchetto. La
   leva la muove il listino;
2. **lo sconto del piano** (`billing_plans.sconto_crediti`), che viaggia con
   l'abbonamento e vale su qualunque pacchetto.

Fonderli in un prezzo solo avrebbe reso impossibile la domanda che la pagina
d'acquisto esiste per rispondere: **«mi conviene salire di piano?»**. Con un
numero solo non si vede quale metà del prezzo cambierebbe.

### La riga che va in pagina è aritmetica, non uno slogan

«Col piano superiore risparmi il 10%» non è un'informazione. L'informazione è
**se quel 10% ripaga la differenza di canone**, e dipende da quanto quel
cliente consuma davvero.

`confrontaPiani()` mette a confronto, per ogni piano superiore: il canone in più
all'anno (su **13,04 cicli**, non 12 — il ciclo è di 28 giorni) contro il
risparmio sui crediti al ritmo misurato. E ordina per netto.

Il caso che rende la funzione utile, ed è nelle prove: a 1.500 € al mese di
crediti **vince il piano di mezzo, non quello più caro** — il 20% del top vale
3.600 € l'anno e il suo canone in più ne costa 3.913. A 3.000 € al mese il
sorpasso avviene, e il consiglio cambia da solo senza che nessuno tocchi il
listino.

Tre regole ferme:

- **senza un ritmo misurato non si consiglia un piano.** `confrontaPiani()`
  torna `null`: «non lo so» e «non conviene» non sono la stessa risposta, e
  mostrare la seconda al posto della prima è vendere;
- **quando non conviene si dice da quando converrebbe.** La `soglia` è il
  consumo mensile a cui i due si pareggiano: non «non conviene», ma «ti
  conviene da 180 € al mese in su»;
- **non si propone mai di scendere di piano.** Il piano porta anche funzioni, e
  non sappiamo valutarle qui.

---

## Due difetti veri trovati nel listino

`volumeCoerente()` e `ricarico()` girano ora nella console dei pagamenti, e sui
dati di produzione dicono due cose:

| Pacchetto | Prezzo | Valore | Per euro generato | Ricarico |
|---|---|---|---|---|
| Ricarica 25 | 29 € | 25 € | 1,160 | **+16,0%** |
| Ricarica 50 | 59 € | 50 € | 1,180 | **+18,0%** |
| Ricarica 100 | 109 € | 110 € | 0,991 | **−0,9%** |
| Ricarica 250 | 259 € | 290 € | 0,893 | **−10,7%** |

1. **Lo sconto a volume è invertito in basso**: la ricarica da 50 costa *più*
   all'unità di quella da 25. Il listino insegna a comprare piccolo, ed è un
   conto che nessun cliente fa — quindi nessuno lo scopre.
2. **I due pacchetti grandi hanno ricarico negativo**: più uno compra, più ci
   rimettiamo. Sulla 250 sono 31 € di generazione regalati a ogni acquisto.

Non li ho corretti: il prezzo è una decisione commerciale, e sta in tabella
apposta perché cambiarlo non sia un deploy. La console ora li segnala in rosso.

---

## Chi ha speso, dentro l'account

`ai_spend.attore` e `ai_usage.attore` portano l'email di chi ha avviato il
lavoro; `v_spesa_persona` li aggrega per giorno e voce, e il pannello sta in
fondo a `/crediti`.

Due decisioni:

- **le spese di sistema restano senza nome.** Cron, coda e callback del
  fornitore non hanno una sessione: la view le dichiara `(non tracciato)`.
  Attribuirle a qualcuno sarebbe peggio che lasciarle anonime;
- **generazioni e Claude restano due voci separate.** Sono due soldi diversi —
  euro di valore generativo contro token a listino — e un totale solo
  nasconderebbe quale delle due sta crescendo.

---

## Cosa resta da decidere (non da programmare)

`billing_plans.sconto_crediti` è a **zero su tutti i piani**: il campo è nuovo e
i valori commerciali non li invento io. Finché resta a zero la riga «col piano
X risparmieresti» non compare — correttamente, perché non ci sarebbe niente di
vero da dire.

Si imposta in Superadmin → Crescita, campo **«Sconto crediti %»** sulla riga del
piano. Per orientarsi: con un cliente che consuma 200 € di crediti al mese, uno
sconto del 10% vale 240 € l'anno, e ripaga fino a **18 € al mese** di canone in
più.
