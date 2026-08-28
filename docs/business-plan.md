# Business plan — l'offerta e gli incassi

Rigenerato il 28 agosto 2026 sui dati veri del database di produzione
(`fpmdjyibriirwkvuweua`), non su un modello a parte. Ogni numero in questo
documento o viene da una query, o è dichiarato come proiezione.

Regola ferma, la stessa del resto del progetto: **una cifra che non sappiamo
si scrive come non saputa.** Un business plan costruito su numeri comodi non
è ottimista, è inutilizzabile — perché è quello su cui poi si decide.

---

## 0. Dove siamo davvero, al 28 agosto 2026

| Fatto | Numero | Fonte |
|---|---|---|
| Account sul sistema | **6** | `accounts` |
| Account che pagano | **0** — tutti a `monthly_price = 0` | `accounts` |
| Ricavo ricorrente (MRR) | **0 €** | `accounts` |
| Ordini di crediti | **0** | `credit_orders` |
| Righe di libro mastro crediti | **0** | `credit_ledger` |
| Prodotti Whop mappati | **0** | `whop_prodotti` |
| Ricariche del pool fornitore | **0** | `pool_ricariche` |
| Studenti in delivery | **3**, tutti dati di prova | `del_studenti` |
| Spesa generativa misurata | **162,20 €** in 26 giorni | `ai_spend` |
| Ad prodotte | **31 progetti**, 640 scene, 335 clip | `studio_*` |

Il sistema è costruito. **Il sistema non ha ancora incassato un euro.**

Questa non è una premessa negativa: è la ragione per cui il piano parte dalla
formula degli incassi e non dalle proiezioni. Le proiezioni si scrivono in un
pomeriggio. Il meccanismo che trasforma un pagamento in un account attivo, no
— e oggi quel meccanismo ha tre pezzi scollegati (§6).

---

## 1. Le tre linee di ricavo

Non è un business, sono tre, e hanno cassa, margine e rischio diversi.
Trattarle come una sola è il modo più rapido per non capire quale sta pagando.

| Linea | Cosa si vende | Cassa | Margine | Rischio |
|---|---|---|---|---|
| **Abbonamento** | accesso al software + un rubinetto di generazione | ricorrente, piccola, prevedibile | alto e **strutturalmente protetto** (§3) | churn |
| **Crediti** | generazione oltre il rubinetto | anticipata, a scatti | oggi **negativo su due pacchetti su quattro** (§4) | esposizione sul consumo |
| **Delivery** | un percorso con un coach | anticipata, **grande** | non misurabile: il prezzo non è in tabella (§5) | costo umano, capacità |

La delivery è il motore di cassa: è l'unica che incassa quattro cifre in un
colpo. L'abbonamento è il motore di valore: è l'unico che non va rivenduto
ogni volta. I crediti non sono un ricavo, sono **un debito che si accende**:
un credito venduto è generazione promessa e non ancora consegnata.

---

## 2. Il costo di una cosa — l'unico numero già misurato

Tutto il resto del piano poggia qui. Dal 31 luglio al 25 agosto 2026, su 601
generazioni consolidate (`v_costo_output`, `v_costo_generazione`):

| Output | Costo mediano | Generazioni | Righe confermate dal fornitore |
|---|---|---|---|
| Immagine (`nano-banana-2`) | **0,036 €** | 389 | 354 |
| Clip fino a 5s (`kling-3.0`) | **0,364 €** | 22 | 22 |
| Clip 6–10s (`kling-3.0`) | **0,727 €** | 153 | 149 |
| Clip 11–15s | **1,00 €** | 25 | 25 |
| Clip oltre 15s | **1,364 €** | 6 | 6 |
| Ridoppio lip-sync (`volcengine`) | **0,364 €** | 20 | 15 |

**Un'ad intera** (`v_costo_progetto`, 21 progetti con spesa):

| | |
|---|---|
| Costo **mediano** | **5,64 €** |
| Costo medio | 7,72 € |
| Minimo / massimo | 0,04 € / 26,35 € |
| Generazioni per ad | 33,6 |

Si usa la **mediana** e non la media: una VSL da 26 € in mezzo a venti ad da
sei sposta la media e non sposta il prezzo che devi fare.

Due note che il conto porta con sé:

- **il 70% del costo è ancora stima.** 178 righe su 601 hanno il costo
  confermato dal fornitore; le altre portano la prenotazione. Il totale è
  quindi un preventivo accurato, non una fattura;
- **il ragionamento costa niente.** 298 chiamate a Claude = 2,47 €, l'1,5% del
  totale. Il costo di questo business è la generazione video, punto. Ogni
  ottimizzazione sui prompt è ottimizzazione dell'1,5%.

---

## 3. La formula dell'offerta

### 3.1 L'unità non è il credito, è l'ad

Un cliente non compra «30 € di generazione»: compra **quante ad può girare
questo mese**. La formula che deve stare sulla pagina prezzi è una sola:

```
ad_al_mese(piano) = crediti_erogati(piano) / costo_mediano_ad
```

Con il costo mediano misurato di **5,64 €**, i piani a listino oggi valgono:

| Piano | Canone / 28 gg | Erogato | **Ad al mese** | Settimane del rubinetto |
|---|---|---|---|---|
| **Piano A** | 79,90 € | 30 € | **5,3** | 15 + 5 + 5 + 5 |
| **Piano B** | 119,90 € | 60 € | **10,6** | 30 + 10 + 10 + 10 |
| **Piano C** | 379,90 € | 199 € | **35,3** | 100 + 33 + 33 + 33 |

La prima settimana è più grossa delle altre di proposito: serve a far provare
il prodotto quando l'interesse è al massimo. È già scritto in tabella
(`billing_plans.crediti_settimane`) e già erogato dal cron.

### 3.2 Il margine, e perché non può andare sotto zero

```
M(piano) = canone − erogato × u × (1 − s)

  u = tasso di utilizzo del rubinetto (0…1)
  s = sconto d'acquisto sul pool fornitore
```

**`s` oggi vale zero, ed è verificato.** Il listino KIE in tabella
(`listino_fornitori`) dichiara 0,00454545 €/credito con la nota: *«5 $ per
1.000 crediti e 50 $ per 10.000 — stesso prezzo unitario su entrambi i tagli»*.
Comprare più grosso non fa risparmiare niente. Chi progetta il listino di
vendita contando su uno sconto di volume sta contando su una cosa che non c'è.

Con `s = 0`, il margine per ciclo:

| Piano | u = 1,0 (consuma tutto) | u = 0,6 | u = 0,3 |
|---|---|---|---|
| **A** | 49,90 € — **62,5%** | 61,90 € — 77,5% | 70,90 € — 88,7% |
| **B** | 59,90 € — **50,0%** | 83,90 € — 70,0% | 101,90 € — 85,0% |
| **C** | 180,90 € — **47,6%** | 260,50 € — 68,6% | 320,20 € — 84,3% |

**La proprietà strutturale che vale più di tutte le percentuali:** il
rubinetto ha un tetto, quindi `u` non può superare 1. Il margine peggiore
possibile è la colonna di sinistra. **Nessun piano può andare in perdita**,
qualunque cosa faccia il cliente — ed è la ragione per cui i crediti si
erogano a settimana e non si accumulano: un credito che si accumula è un
debito che cresce senza tetto.

### 3.3 `u` è il numero che ancora manca

Il tasso di utilizzo decide se il margine è il 50% o l'85%. Oggi **non è
misurato**, perché nessuno paga. È la prima cosa da raccogliere appena c'è un
cliente vero, e si legge già: `v_credit_bucket` separa l'erogato dal comprato,
e la riga negativa `scaduto` dice esattamente quanto rubinetto è andato perso.

Ipotesi ragionevole per il primo modello, dichiarata come ipotesi: **u ≈ 0,6**.
Chi compra un abbonamento a un software creativo lo usa a raffiche, non in
modo lineare, e le settimane in cui non gira niente sono quelle che scadono.

---

## 4. Il buco nel listino dei crediti

I pacchetti fuori rubinetto (`credit_packs`), con il ricarico calcolato:

| Pacchetto | Prezzo | Valore erogato | Ricarico | **Margine per vendita** |
|---|---|---|---|---|
| Ricarica 25 | 29 € | 25 € | +16,0% | **+4,00 €** |
| Ricarica 50 | 59 € | 50 € | +18,0% | **+9,00 €** |
| Ricarica 100 | 109 € | **110 €** | **−0,9%** | **−1,00 €** |
| Ricarica 250 | 259 € | **290 €** | **−10,7%** | **−31,00 €** |

**Due pacchetti su quattro vendono sotto costo**, e sono i due che comprano i
clienti che consumano davvero. Un cliente che ricarica 250 € otto volte in un
anno ci costa 248 € di margine perso — e sarebbe il cliente migliore.

Questo funzionerebbe solo con uno sconto d'acquisto ≥ 11% sul pool. Il listino
del fornitore, verificato, dice che quello sconto non esiste.

**Correzione, in una riga di tabella e senza deploy** — è esattamente il caso
per cui i prezzi stanno in `credit_packs` e non nel codice:

| Pacchetto | Valore | Prezzo che tiene il +18% |
|---|---|---|
| Ricarica 100 | 110 € | **129 €** |
| Ricarica 250 | 290 € | **339 €** |

Il ricarico deve **salire** con la taglia, non scendere: chi compra grosso è
chi consuma, e il rischio di scoperto sul pool cresce con lui. Il regalo si fa
sul rubinetto dell'abbonamento, dove c'è un tetto, non sui crediti, dove non
c'è.

---

## 5. La delivery: il costo è al centesimo, il prezzo non esiste

Il percorso col coach è modellato meglio di qualunque altra cosa nel sistema —
dal lato di **chi consegna**. Da `del_pacchetti` e `del_contratti`:

| Pacchetto | Linea | Sessioni | Fee coach | Costo a ore (L1, 20 €/h) |
|---|---|---|---|---|
| SDM Start | mentorship | 3 | 60 € | 60 € |
| **6K in 60** | mentorship | 12 | **200 €** | 240 € |
| SDM Start Pro | mentorship | ignote | 140 € | — |
| Scale to 30K | agency | ignote | 300 € | — |
| Brand Ready (ITA) | done4you | 12 | 320 € | 240 € |
| Brand Internazionale | done4you | 12 | 380 € | 240 € |

Il contratto in vigore (dal 18 luglio 2026): **20 €/ora** al livello 1,
passaggio al livello 2 a **10 call condotte in autonomia con punteggio ≥ 8**,
upsell **2,5%**, DFY **10%**.

Una cosa che si legge solo mettendo le due colonne accanto: per il pacchetto
da 12 sessioni la **fee (200 €) costa meno delle ore (240 €)**. Promuovere un
coach al livello 2 non è solo una leva di qualità, fa risparmiare 40 € a
percorso. Per i due DFY è il contrario — la fee sta sopra le ore perché il
lavoro non finisce con le sessioni.

### Il prezzo non è in nessuna tabella

`del_pacchetti` ha `fee_coach`. Non ha un prezzo di vendita. `del_studenti` ha
`consulenze_acquistate`, non ha quanto sono state pagate. **Il ricavo della
linea che porta più cassa non è misurato da nessuna parte** — e quindi il
margine della delivery, oggi, non è calcolabile dal sistema.

È il buco più grande del piano, e si chiude con due colonne.

### Il break-even di un percorso, con quello che sappiamo

Per «6K in 60», 12 sessioni su 60 giorni:

```
costo_diretto = fee_coach + software_erogato × u + commissione × P

  fee coach                                    200,00 €
  2 cicli di Piano B in omaggio (120 € × 0,6)   72,00 €
                                              ─────────
  costo diretto                               272,00 €

  margine(P) = 0,97 × P − 272
  break-even sul costo diretto:  P = 280 €
```

Il numero che decide non è nessuno di questi: è il **costo di acquisizione**,
e non è misurato. Con la soglia mobile:

| Se il CAC è | Il percorso deve stare sopra |
|---|---|
| 0 € | 280 € |
| 300 € | 590 € |
| 500 € | 796 € |
| 800 € | 1.105 € |

Un percorso venduto a 1.500 € regge un CAC fino a ~1.180 €. Un percorso
venduto a 500 € regge un CAC di 213 €, che per un prodotto ad alto contatto è
un numero difficile. **La delivery si vende alta o non si vende.**

---

## 6. La formula degli incassi

### 6.1 Cassa e competenza non sono la stessa cosa

```
Incasso(mese) =   Σ canoni rinnovati nel mese
                + Σ ricariche crediti pagate nel mese
                + Σ acconti e saldi dei percorsi firmati nel mese
                − commissioni dell'incassatore
                − rimborsi

Ricavo(mese)  =   canoni maturati pro-rata sul ciclo
                + crediti effettivamente consumati
                + sessioni effettivamente erogate
```

La differenza fra le due righe è il cuore del modello:

**Incasso − Ricavo = quello che devi ancora consegnare.**

Un percorso da 1.500 € incassato oggi è cassa oggi e ricavo su 60 giorni. Una
ricarica da 259 € è cassa oggi e ricavo mano a mano che il cliente genera. Il
saldo crediti non consumato **non è utile**: è un debito, ed è già così che il
sistema lo tratta — il saldo si somma da `credit_ledger`, mai da una colonna.

### 6.2 Lo scoperto del pool

```
scoperto = valore venduto e non ancora consumato − pool residuo
```

Se è positivo, hai promesso più generazione di quanta ne hai comprata. La
console lo espone già (`v_pool_stato`, `v_crediti_margine`). Oggi non è
calcolabile: `pool_ricariche` è vuota, quindi il pool residuo è ignoto.

### 6.3 Il margine ha due leve, e restano separate

```
margine_crediti = (prezzo_unitario_di_vendita − costo_unitario_del_pool) × valore_consumato
```

- **sconto in acquisto** (`pool_ricariche`) — lo alzi comprando meglio. Oggi
  verificato a **zero**: KIE non fa sconti di volume;
- **ricarico in vendita** (`credit_packs`) — lo alzi cambiando il listino. Oggi
  è **negativo su due pacchetti** (§4).

Un unico numero «margine» nasconderebbe quale delle due sta reggendo il conto.
Con lo sconto d'acquisto bloccato a zero, **l'unica leva disponibile è il
listino** — ed è la leva che oggi è girata dalla parte sbagliata.

### 6.4 La macchina d'incasso, oggi, non è collegata

Tre pezzi mancanti, e nessuno dei tre è codice da scrivere:

| Manca | Effetto | Come si chiude |
|---|---|---|
| `whop_prodotti` vuota | **un pagamento non attiva niente**: il webhook riceve l'evento e non sa a che piano corrisponde | una riga per prodotto Whop |
| `pool_ricariche` vuota | scoperto e margine reale non calcolabili | una riga per ricarica fatta |
| prezzo di vendita dei percorsi | ricavo della delivery non misurato | due colonne su `del_pacchetti` |

Il webhook Whop è scritto, firmato, deduplicato e testato. Registra ogni
evento che non sa gestire (`whop_eventi`) invece di ignorarlo. **Manca solo la
mappa**, ed è dati, non deploy.

---

## 7. Le proiezioni — dichiarate come proiezioni

Nessuno di questi numeri è misurato. Sono il modello che i numeri veri
dovranno confermare o smentire, e l'unico modo onesto di usarli è controllarli
fra tre mesi.

### 7.1 Abbonamenti, a 40 clienti paganti

Mix ipotizzato 50% A / 35% B / 15% C, `u = 0,6`, `s = 0`:

| | Per ciclo (28 gg) | Per anno (13,04 cicli) |
|---|---|---|
| Ricavo | **5.556 €** | 72.450 € |
| Costo generativo | 1.580 € | 20.605 € |
| **Margine lordo** | **3.976 € — 71,6%** | 51.845 € |

A `u = 1` (tutti consumano tutto) il margine scende a 2.922 €/ciclo — **54%**.
È il pavimento, e regge.

### 7.2 Delivery, a 4 percorsi al mese

A un prezzo di 1.500 € (**da confermare: non è in tabella**), pacchetto 6K in 60:

| | Mese | Anno |
|---|---|---|
| Incasso | 6.000 € | 72.000 € |
| Fee coach | −800 € | −9.600 € |
| Software erogato | −288 € | −3.456 € |
| **Margine lordo, prima del CAC** | **4.912 €** | 58.944 € |

Il CAC non c'è dentro. Con un CAC di 400 € il margine annuo scende a 39.744 €.

### 7.3 I costi fissi non sono in tabella

`recurring_costs` è **vuota**. Ne segue una conseguenza già dichiarata dal
sistema: `Cfix_acq = 0` e la soglia CPA di ONYX è ottimista — la view lo scrive
(`costi_fissi_mancanti`), non lo nasconde.

Da mettere dentro prima di credere a qualunque riga sopra: Vercel, Supabase,
storage, dominio, Skool (99 $/mese), commercialista, e il tempo del fondatore
al suo costo opportunità.

---

## 8. ONYX — la prova, e cosa dice davvero

ONYX è il brand DTC che dovrebbe fare da prova commerciale. I numeri veri
(`orders`, `v_monthly_pnl`):

| Mese | Ordini | Consegnati | **Tasso di consegna** | AOV | Netto |
|---|---|---|---|---|---|
| Maggio | 90 | 51 | **57%** | 46,47 € | +1.211 € |
| Giugno | 117 | 52 | **44%** | 47,20 € | +1.276 € |
| Luglio | 49 | 17 | **35%** | 47,65 € | +152 € |
| Agosto (al 25) | 26 | 0 (in transito) | — | 46,63 € | −251 € |

**Il tasso di consegna è sceso di 22 punti in tre mesi.** In contrassegno il
consegnato *è* il ricavo: con lo stesso AOV e la stessa spesa, un ordine su tre
consegnato invece di uno su due dimezza il fatturato senza che cambi niente
nelle ads.

Due letture, e vanno tenute separate:

1. **come business**, ONYX sta rallentando e ad agosto è in perdita;
2. **come prova**, resta valida: un P&L aperto che mostra anche i mesi brutti
   è più credibile di uno che mostra solo maggio. Il numero brutto dichiarato
   è la ragione per cui ti credono sul resto.

Ma una prova che peggiora non regge per sempre. O il tasso di consegna
risale — ed è un problema di logistica e di qualità del lead, non di
creatività — o la prova va spostata sui brand terzi.

---

## 9. Le cinque cose da fare, in ordine di quanto costa non farle

1. **Correggere i due pacchetti di crediti in perdita.** Due righe di tabella.
   Oggi ogni ricarica grande è un regalo che nessuno ha deciso di fare.
2. **Riempire `whop_prodotti`.** Finché è vuota, un cliente può pagare e non
   ricevere niente. È il blocco fra «il sistema funziona» e «il sistema
   incassa».
3. **Mettere il prezzo di vendita in `del_pacchetti`.** Due colonne. Senza, la
   linea che porta più cassa è l'unica di cui non conosci il margine.
4. **Registrare la prima ricarica del pool** appena si compra. Senza, lo
   scoperto non esiste come numero e si scopre quando finiscono i crediti.
5. **Misurare `u` sul primo cliente vero.** Decide se il margine è il 50% o
   l'85%, cioè se questo business ne regge uno o tre di persone.

Le prime quattro sono righe di tabella: mezz'ora, e nessun deploy. La quinta
richiede un cliente che paga, che è il punto di tutto il resto.

---

## 10. Come si rompe

- **Un fornitore che alza i prezzi.** `listino_fornitori` è versionato e la
  storia non si ri-prezza: è la protezione giusta e c'è. Ma il margine si
  comprime subito, e con `s = 0` non c'è cuscinetto. La leva resta il listino.
- **Un cliente che consuma tutto il rubinetto ogni settimana.** Non fa perdere
  soldi (§3.2) ma azzera il margine dell'abbonamento: quel cliente si porta
  sui crediti, e i crediti devono avere un ricarico positivo.
- **La capacità dei coach.** La delivery scala con le persone. A 4 percorsi/mese
  con 12 sessioni ognuno servono ~48 ore di call al mese: un coach a tempo
  pieno. Il quinto percorso richiede il secondo coach, e il costo sale a
  gradino, non in proporzione.
- **Un solo fondatore.** Supporto, sviluppo, vendita e delivery sulla stessa
  persona. Il primo collo di bottiglia non sarà il prodotto: sarà l'onboarding.
- **ONYX che smette di essere una prova.** Se il tasso di consegna resta sotto
  il 35%, il P&L aperto racconta un brand che non funziona — e sarebbe la prova
  sbagliata per vendere uno strumento di marketing.

---

## Fonti

Tutte le cifre di questo documento vengono da queste query, eseguite il
28 agosto 2026 sul progetto di produzione:

- piani e rubinetti — `billing_plans`
- listino crediti — `credit_packs`
- costo unitario del fornitore — `listino_fornitori`
- costo misurato per output e per ad — `v_costo_output`, `v_costo_progetto`
- spesa consolidata e chiamate Claude — `ai_spend`, `v_ai_usage_daily`
- pacchetti e contratti della delivery — `del_pacchetti`, `del_contratti`
- stato degli account — `accounts`
- P&L e ordini di ONYX — `v_monthly_pnl`, `orders`

Le proiezioni del §7 sono le uniche cifre non misurate, e sono etichettate
come tali riga per riga.
