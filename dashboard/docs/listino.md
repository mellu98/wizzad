# Il listino — la scala, il rubinetto e i pack

Solo lato abbonamento: canone ricorrente con **erogazione settimanale di
crediti**, più i **pack extra** per chi finisce il rubinetto. La delivery col
coach resta fuori da questo documento (`docs/business-plan.md`).

La struttura viene dalla lavagna del CEO del 28 agosto 2026. La matematica sta
in `lib/listino-conti.ts` — **funzione pura**, 48 prove in
`scripts/prova-listino.ts` — e il costo di un'ad è quello **misurato**:
**5,64 €** di mediana su 21 progetti veri (`v_costo_progetto`).

Regola ferma: nessuna cifra qui è scritta a mano. Sono tutte calcolate dalla
funzione pura sui prezzi e sui rubinetti che stanno in `billing_plans`.

---

## 1. La scala

| | Canone / 28 gg | Rubinetto settimanale | Eroga | **Ad al mese** |
|---|---|---|---|---|
| **Trial di lancio** | 49,90 € | `15 → 5 → 5 → 5` | 30 € | **5,3** |
| **Piano A** | 79,90 € | `15 → 5 → 5 → 5` | 30 € | **5,3** |
| **Piano B** | 119,90 € | `30 → 10 → 10 → 10` | 60 € | **10,6** |
| **Piano C** | 379,90 € | `100 → 33 → 33 → 33` | 199 € | **35,3** |

Gli upgrade, con lo sconto valido **solo se fatto nella prima settimana** del
piano in corso:

| Salto | Sconto | Prezzo |
|---|---|---|
| → **B** | −20 € | **99,90 €** |
| → **C** | −100 € | **279,90 €** |

La prima settimana è più grossa delle altre di proposito: serve a far provare
il prodotto quando l'interesse è al massimo. Quello che non si usa **scade** —
è ciò che rende il costo prevedibile, e quindi il prezzo sostenibile.

### Cosa il database ha già

`billing_plans` contiene **A, B e C esattamente come sulla lavagna**: prezzi,
quote settimanali, limiti dei modelli (15/5, 30/15, 100/50) e funzioni. Non
c'è nulla da riscrivere lì.

Mancano tre cose: il **trial a 49,90 €**, il **meccanismo degli sconti** di
upgrade, e la **finestra della prima settimana** che li condiziona.

---

## 2. Sette conti che sulla lavagna non tornano

Non sono pignolerie: cambiano il margine dichiarato di ogni riga.

| Dove | La lavagna dice | Il conto vero | Perché |
|---|---|---|---|
| Piano A | crediti erogati **25 €** | **30 €** | `15+5+5+5` — il cron eroga le settimane, non il totale scritto a parte |
| Trial | crediti erogati **25 €** | **30 €** | stesso rubinetto di A |
| Upgrade → B | crediti erogati **50 €** | **60 €** | `30+10+10+10` |
| Piano C | crediti erogati **200 €** | **199 €** | `100+33+33+33` |
| Piano A | netto se consuma tutto **55 €** | **49,90 €** | `79,90 − 30` |
| Piano C | netto se consuma tutto **170 €** | **180,90 €** | `379,90 − 199` |
| Upgrade → B | netto se consuma tutto **100 €** | **39,90 €** | 100 € è il netto se *non* consuma |
| Upgrade → C | netto se consuma tutto **180 €** | **80,90 €** | 180 € è il netto del C a prezzo pieno |

**La regola che li risolve tutti: il rubinetto è la somma delle settimane.**
Quello che il cron eroga sono le quote; un totale scritto accanto è una
seconda verità e diverge al primo ritocco. La funzione `tapDiscorde()` esiste
apposta per non doverlo più sommare a mente.

Da qui in poi tutti i numeri usano i rubinetti veri: **30 / 60 / 199**.

---

## 3. Il pavimento — il margine con il cliente che consuma tutto

```
M(piano) = canone − rubinetto × u × (1 − s)

  u = frazione di rubinetto consumata, fra 0 e 1
  s = sconto d'acquisto sul pool fornitore
```

**`s = 0`, verificato**: il listino KIE in tabella dichiara lo stesso prezzo
unitario su 1.000 e su 10.000 crediti. Comprare più grosso non fa risparmiare
niente, quindi non esiste cuscinetto dal lato acquisto.

Il rubinetto ha un tetto, quindi **`u` non può superare 1**: esiste un
pavimento, ed è l'unico numero su cui si può promettere qualcosa.

| Piano | Prezzo | Rubinetto | Netto al pavimento | **Margine** |
|---|---|---|---|---|
| Piano A | 79,90 € | 30 € | 49,90 € | **62,5%** |
| Piano B | 119,90 € | 60 € | 59,90 € | **50,0%** |
| Piano C | 379,90 € | 199 € | 180,90 € | **47,6%** |
| Trial | 49,90 € | 30 € | 19,90 € | **39,9%** |
| B scontato | 99,90 € | 60 € | 39,90 € | **39,9%** |
| **C scontato** | 279,90 € | 199 € | 80,90 € | **28,9%** |

**Nessun piano può andare in perdita**, qualunque cosa faccia il cliente. È la
proprietà che vale più di ogni percentuale, e viene direttamente dal tetto
settimanale.

Ma la scala si inverte: se lo sconto è **ricorrente**, il cliente che sale
tutta la scala e consuma tutto è quello con il margine percentuale peggiore
del listino — **28,9% contro il 62,5% di chi resta su A**.

In valore assoluto C scontato rende comunque di più (80,90 € contro 49,90 €).
Quello che si assottiglia è il **cuscinetto**: se il fornitore alzasse i prezzi
del 30%, A passerebbe da 49,90 a 40,90 €, e C scontato da 80,90 a 20,20 €.

---

## 4. Il conto che decide il listino: salire, o ricaricare

Un cliente che ha finito il rubinetto ha due strade, e sceglie la più economica
per euro di generazione. **Un upgrade che costa più di una ricarica non si
vende**, per quanto il piano sopra sia migliore.

Con i pack ricalibrati al +18% (§5), un euro di generazione comprato a
pacchetto costa **1,17 €**.

| Salto | Costa | Dà rubinetto | € per € di generazione | Conviene? |
|---|---|---|---|---|
| A → B, prezzo pieno | +40 € | +30 € | **1,33** | ✗ meglio ricaricare |
| B → C, prezzo pieno | +260 € | +139 € | **1,87** | ✗ meglio ricaricare |
| A → B, scontato | +20 € | +30 € | **0,67** | ✓ |
| B → C, scontato | +160 € | +139 € | **1,15** | ✓ di misura |

**A prezzo pieno nessuno dei due upgrade si vende sul rubinetto.** Gli sconti
non sono un regalo: sono esattamente ciò che serve perché salire torni a
convenire.

E qui il conto dice una cosa che a occhio non si vede — lo sconto **minimo**
che pareggia una ricarica:

| Salto | Serve almeno | La lavagna dà | |
|---|---|---|---|
| A → B | **4,93 €** | 20 € | quattro volte il necessario |
| B → C | **97,51 €** | 100 € | tarato quasi al centesimo |

I 100 € su C non sono un numero tondo scelto a caso: sono **97,51 € arrotondati
per eccesso**, cioè il minimo che rende l'upgrade competitivo con una ricarica.
I 20 € su B, invece, sono 15 € regalati oltre il necessario.

### E qui le due condizioni si scontrano

Su C, per rendere l'upgrade attraente servono **almeno 97,51 €** di sconto.
Per restare sopra il **40% di margine** al pavimento se ne possono dare al
massimo **48,23 €**.

> **Non esiste uno sconto ricorrente su C che sia insieme attraente e sopra il
> 40%.** Le due soglie non si incontrano.

Non è un errore di chi ha disegnato il listino: è che **il salto B → C è troppo
grande** — 260 € di differenza per 139 € di rubinetto in più. Il rubinetto di C
non giustifica il suo prezzo, e nessuno sconto lo può aggiustare senza mangiare
il margine.

Tre uscite, e sono tutte legittime:

1. **Sconto di un ciclo solo.** I 100 € rientrano in **0,55 cicli** di margine
   pieno, i 20 € in **0,33**. Il conflitto sparisce perché lo sconto non è di
   regime. Costo: al secondo rinnovo il prezzo salta del +36%, ed è il momento
   in cui la gente disdice.
2. **Accettare il 28,9%** e tenere lo sconto ricorrente. In valore assoluto C
   scontato resta il piano che rende di più; il cuscinetto è più sottile e va
   saputo.
3. **Alzare il prezzo dei pack.** Non tocca i piani: se ricaricare costasse
   **1,33 €/€** (pack pro a 387 €), l'upgrade A → B si venderebbe **senza
   nessuno sconto**. Su B → C servirebbe comunque uno sconto di 74,70 €, ancora
   sopra i 48,23 sostenibili — il salto resta troppo grande.

**La lettura più onesta è però la quarta:** C non si vende sul rubinetto, e non
deve. Ha metatracker, autoediting, onboarding personalizzato, call col founder,
corso premium, assistenza WhatsApp, corsia preferenziale e lo sconto agency del
20%. Quelle valgono i 260 € di differenza molto più dei 139 € di crediti in più.
Se la pagina prezzi vende C sui crediti sta vendendo la cosa sbagliata — e lo
sconto di 100 € serve a far provare, non a pareggiare un conto che il cliente
non fa.

---

## 5. I pack extra, col markup decrescente

Il pack serve a chi **finisce il rubinetto**. Non è un secondo listino: è la
valvola dello stesso.

Il markup parte dal **30%** sulla taglia più piccola e **scende al salire**.

| Pack | Valore | Markup | **Prezzo** | Costo per € di generazione | Ad | Resta a noi |
|---|---|---|---|---|---|---|
| Ricarica 25 | 25 € | **30%** | **32,50 €** | 1,30 € | 4,4 | +7,50 € |
| Ricarica 50 | 50 € | **26%** | **63,00 €** | 1,26 € | 8,9 | +13,00 € |
| Ricarica 100 | 110 € | **22%** | **134,20 €** | 1,22 € | 19,5 | +24,20 € |
| Ricarica 250 | 290 € | **18%** | **342,20 €** | 1,18 € | 51,4 | +52,20 € |

Contro il listino di oggi, i quattro pack passano da **−19 €** a **+96,90 €**
di margine complessivo: due dei quattro oggi vendono sotto costo — «Ricarica
100» perde 1 € a vendita, «Ricarica 250» ne perde 31.

### Il markup decrescente è una scelta commerciale, non un riflesso del costo

Sul pool del fornitore **non esiste sconto di volume**: il listino in tabella
dichiara lo stesso prezzo unitario su 1.000 e su 10.000 crediti. Quindi ogni
punto di markup lasciato sul pack grande è margine ceduto per una convenzione
di mercato — legittima, e da sapere.

Ha però un effetto secondario che si vede solo mettendolo accanto alla scala
dei piani, e va in due direzioni opposte:

**Sul piano piccolo il markup alto lavora a favore.** Con il pack da 25 € a
1,30 €/€, salire da A a B costa 1,33 €/€: praticamente lo stesso. Lo sconto
che serve per rendere l'upgrade preferibile **crolla da 4,60 € a 1,00 €** —
cioè i 20 € della lavagna diventano largamente sovrabbondanti, e l'upgrade
A → B si vende quasi da solo.

**Sul piano grande lavora contro.** Il pack da 290 € a 1,18 €/€ è esattamente
ciò che permette a un cliente di **non salire mai a C**: chi consuma tanto
trova più conveniente ricaricare. Lo sconto necessario su B → C resta di
**95,98 €** — praticamente identico a prima.

| Se il markup del pack grande fosse | Lo sconto necessario su B → C |
|---|---|
| 18% *(decrescente)* | **95,98 €** |
| 30% *(fermo alla base)* | **79,30 €** |
| 52% *(irrealistico)* | 48,23 € — la soglia sostenibile |

Nemmeno un markup del 30% su tutta la scala basta a portare l'upgrade B → C
dentro i 48,23 € che il margine regge. **Il problema di C non si risolve dai
pack**, e questo lo dimostra: C si vende sulle funzioni.

### Due regole ferme

1. **Un pack non deve costare meno del rubinetto che sostituisce.** Se
   ricaricare è più economico che salire di piano, la scala smette di essere
   una scala: il cliente si ferma sul piano piccolo e ricarica — che è la
   configurazione con il churn più alto, perché non ha niente da perdere
   disdicendo.
2. **Il markup si dichiara per taglia, in tabella.** Una percentuale sola per
   tutto il listino nasconde su quale taglia si sta perdendo, ed è come sono
   nati i due pack in perdita di oggi.

---

## 6. Il trial cannibalizza il piano A

Il trial di lancio costa **49,90 €** ed eroga **lo stesso rubinetto di A**
(30 €), con le stesse funzioni. A costa **79,90 €**.

> Nessuno comprerà mai il Piano A. Non è una previsione: è aritmetica, e la
> funzione `cannibalizza()` la restituisce come tale.

Tre modi di chiuderla, in ordine di quanto sono onesti col cliente:

1. **Il trial dura un ciclo solo** e poi diventa A a prezzo pieno. È quello che
   «trial» significa, e va scritto sul cartellino — non scoperto al rinnovo;
2. **il trial eroga meno** — `10 → 3 → 3 → 3` = 19 €, cioè 3,4 ad — e allora
   può anche restare in vendita;
3. **A sparisce** e il trial *è* il piano d'ingresso a 49,90 €. Margine al
   pavimento 39,9%: regge, ma la scala perde il gradino con il margine migliore
   di tutto il listino.

---

## 7. Il flusso email dura più dell'offerta che spinge

La lavagna dice **«flusso email x upgrade 15 giorni»** e, sotto lo sconto,
**«se upgrade fatto nella prima settimana»**.

Sono sette giorni di offerta e quindici di email: **otto giorni di messaggi che
spingono uno sconto già scaduto.** È il modo più rapido di insegnare a un
cliente che le scadenze non sono vere.

O la finestra è di 15 giorni — e allora lo sconto costa di più, perché lo prende
anche chi avrebbe aspettato — o il flusso si accorcia a 7. La seconda è più
coerente con il rubinetto, che è settimanale: **la scadenza dello sconto
coincide con la fine della prima quota**, ed è una scadenza che il cliente
*sente*, perché è il giorno in cui i crediti grossi finiscono.

---

## 8. Tre piani pubblici erogano zero

Nel listino sono ancora `pubblico = true`, con `crediti_settimane` vuoto:

| Piano | Prezzo | Rubinetto | Problema |
|---|---|---|---|
| **Ads AI** | 97 € | **niente** | sta fra A e B e dà meno di entrambi |
| **Pro** | 197 € | **niente** | fra B e C, senza crediti |
| **Beta** | 0 € | **niente** | tetto AI a 5 € ma nessuna erogazione |

Un cliente che compra Ads AI a 97 € paga più del Piano A e **non riceve nessun
credito**. Il controllo di coerenza del listino (`lib/piani-coerenza.ts`,
17 prove) non lo segnala perché guarda moduli e funzioni, non il rubinetto.

Due cose da fare: togliere i tre dal pubblico, e **aggiungere al controllo la
regola mancante** — *un piano a pagamento con un ciclo di erogazione e nessuna
quota settimanale non vende niente, vende un'attesa.*

---

## 9. Le decisioni prese

| Domanda | Decisione |
|---|---|
| Lo sconto di upgrade è ricorrente o di un ciclo? | **Dura N cicli e poi finisce.** L'offerta stessa è a tempo: scaduta, non torna |
| Il trial dura un ciclo o resta in listino? | **Sei cicli a 49,90 €**, poi Piano A a prezzo pieno |
| La finestra dello sconto è 7 o 15 giorni? | **7 giorni**, coerente col rubinetto settimanale. Il flusso email si accorcia |
| *(nuovo)* L'annuale pagato in una volta | **Sì, con uno sconto contenuto** |

### Lo sconto d'ingresso è un costo di acquisizione

Non è un ricavo perso: è quello che si paga per comprare un cliente, versato
in ricavo invece che in pubblicità. Va confrontato con il CAC, non col listino.

| Sconto | Cicli | Costo per cliente |
|---|---|---|
| Trial → A (−30 €) | 6 | **180 €** |
| Upgrade → B (−20 €) | 3 | **60 €** |
| Upgrade → C (−100 €) | 3 | **300 €** |
| Upgrade → C (−100 €) | 6 | 600 € — troppo, per un solo gradino |

**Tre cicli sugli upgrade e sei sul trial**, ed è asimmetrico di proposito:
lo sconto su C vale cinque volte quello sul trial in valore assoluto, quindi
deve durare meno. Sei cicli su C costerebbero 600 € a cliente, più di quanto
molte campagne paghino un lead.

### Il costo vero pesa meno di quello nominale, ma più di quanto sembri

Chi abbandona durante i cicli scontati non arriva mai al prezzo pieno, quindi
il conto non è una semplice sottrazione. Con un abbandono del 6% per ciclo:

| | Valore di un cliente |
|---|---|
| Entrato a prezzo pieno su A | **831,67 €** |
| Entrato dal trial (6 cicli a 49,90 €) | **676,60 €** |
| Differenza | **155,07 €** — meno dei 180 € nominali |

Ma la lettura in percentuale ribalta il segno: al 6% di abbandono il trial
costa il **18,6%** del valore di un cliente; al 15% ne costa il **37,4%**.
**Lo sconto d'ingresso è la leva che peggiora più in fretta se la gente se ne
va presto** — è un investimento sulla permanenza, non sull'acquisizione.

### L'annuale: si sconta la cassa, non il ricavo

Il ciclo dura 28 giorni, quindi **un anno sono 13,04 cicli e non 12**.
Vendere «dodici mensilità» regala di fatto il tredicesimo ciclo: è uno sconto
del **7,7%** che nessuno ha deciso, sopra a quello dichiarato. L'annuale si
vende come **13 cicli**, e lo sconto si scrive.

Con il **10%** — abbastanza per farlo scegliere, non tanto da svuotare il
margine:

| Piano | 13 cicli a listino | Annuale −10% | Rubinetto erogato | Margine | vs mensile |
|---|---|---|---|---|---|
| A | 1.038,70 € | **934,83 €** | 390 € | 544,83 € · 58,3% | 62,5% |
| B | 1.558,70 € | **1.402,83 €** | 780 € | 622,83 € · 44,4% | 50,0% |
| C | 4.938,70 € | **4.444,83 €** | 2.587 € | 1.857,83 € · 41,8% | 47,6% |

Lo sconto costa 4 punti di margine e in cambio porta **tredici cicli di cassa
il primo giorno**, mentre il rubinetto continua a costare una settimana per
volta. È l'unica riga del listino che finanzia il resto — e su un business
senza capitale è la differenza fra crescere e aspettare.

Due regole: **l'annuale non si somma allo sconto d'ingresso** (sarebbero due
sconti sullo stesso cliente), e **non si rimborsa pro-rata** — o si rimborsa
al netto del rubinetto già erogato, che è generazione già pagata al fornitore.

---

## 10. Cosa è pronto e cosa manca

**Pronto:** i tre piani in `billing_plans` con prezzi, rubinetti, limiti dei
modelli e funzioni; il cron di erogazione settimanale, idempotente su
`(brand, ciclo)` e senza recupero delle settimane saltate; i due secchi
(`v_credit_bucket`) che consumano prima ciò che scade; il libro mastro che somma
il saldo invece di scriverlo; il webhook Whop firmato e deduplicato.

**Manca:**

1. **il piano trial** a 49,90 € — una riga in `billing_plans`;
2. **lo sconto a termine**: un prezzo con una scadenza in cicli sull'account,
   più la finestra di 7 giorni per rivendicarlo;
3. **i tre piani annuali** — tre righe, prezzo per 13 cicli;
4. **la mappa `whop_prodotti`**, vuota: oggi un pagamento non attiva niente;
5. **il ricalibro dei due pack** in perdita;
6. **la regola mancante** nel controllo di coerenza (§8).

I punti 1, 4, 5 e 6 sono righe di tabella e una funzione pura: mezz'ora. Il 2 e
il 3 aspettano la decisione.
