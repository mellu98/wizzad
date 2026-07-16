# Jarvis — Metrics Spec (M1A)

Documento ufficiale delle metriche economiche. **Fonte di verità delle
formule.** La logica vive nelle view SQL; il frontend non ricalcola nulla.

Stato: bozza per approvazione M1A. Nessuna metrica qui descritta è ancora
implementata; questo file precede le migration.

---

## 0. Principi non negoziabili

1. **Reale vs stimato è sempre esplicito.** Ogni valore espone `is_estimated`
   e, se stimato, non viene mai chiamato "incassato" o "consegnato".
2. **CPD parziale dichiarato.** Se mancano componenti di costo (es. packaging,
   fee carta), il CPD si calcola con ciò che c'è e si dichiara incompleto
   (`completeness`, `missing_components`). Mai assumere valori.
3. **Nessuna duplicazione economica nel frontend.** Le pagine leggono view.
4. **Additività dei dati.** Migration additive; niente riscritture distruttive.
5. **Lag logistico rispettato.** Le consegne di oggi vengono da ordini di
   giorni precedenti: non si divide la spesa di oggi per le consegne di oggi
   come metrica di redditività (vedi §3).

---

## 0-bis. Strategia monetaria (arrotondamento)

- Calcoli e storage a **precisione piena** (`numeric`), nessun arrotondamento
  intermedio.
- Arrotondamento **solo in presentazione**: half-up a **2 decimali** (centesimi).
  Es. fee carta su 47,15 €: `47,15 × 1,9% + 0,25 = 1,14585 → 1,15 €`.
- Le percentuali sono salvate come percentuale (es. `1.9`), non come frazione;
  la divisione `/100` avviene all'applicazione sul valore del pagamento.
- Implementazione condivisa in `dashboard/lib/money.ts` (M1B); le view SQL non
  arrotondano gli importi grezzi.

## 1. Glossario ricavi (mai confondere)

| Termine | Definizione | Reale/Stimato |
|---|---|---|
| **Gross Order Value (GOV)** | somma `gross_total` degli ordini acquisiti, qualunque esito | reale |
| **Ricavi realizzati** | carta (sempre) + COD **consegnato** | reale |
| **Ricavi attesi** | ricavi realizzati + (valore COD ancora in attesa × delivery rate storico) | **stimato** |
| **Cassa ricevuta** | denaro effettivamente accreditato (carta subito; COD dopo sblocco contrassegno) | reale |
| **Margine realizzato** | ricavi realizzati − costi realizzati | reale |
| **Margine previsto** | ricavi attesi − costi attesi | **stimato** |

> Rinominare l'attuale label "Incassato previsto" → **"Ricavi attesi"** (M1B).

---

## 2. Naming dei componenti di costo

Sorgente unica: tabella `cost_components` (vedi §9). Tipi:
`cogs`, `fulfillment`, `shipping`, `giacenza`, `reso`, `riconsegna`,
`fee_cod`, `fee_payment`, `packaging`, `operating`, `other_variable`.

**Alternative vs cumulative.** Ogni regola ha `rule_group` e `stacking_mode`:
- `exclusive` — nello stesso `rule_group` vince **una sola** regola (per
  priorità/specificità). Es. tariffa base che a seconda del contratto sostituisce
  un'altra.
- `additive` — le regole si **sommano**. Es. fee carta = `1,9%`
  (`percentage_of_payment`) **+** `0,25 €` (`fixed_per_order`), stesso
  `rule_group`, entrambe applicate.

> **No doppio conteggio ≠ eliminazione automatica.** Fulfillment e shipping
> possono essere due costi reali distinti: si gestiscono con `rule_group` e
> `stacking_mode` espliciti, non eliminando una voce solo perché entrambe
> esistono. Il resolver `get_applicable_cost_components` ritorna tutte le
> additive + la vincente di ogni gruppo exclusive.

**Basi esplicite.** Il resolver richiede `p_applies_to text[]`: il chiamante
dichiara sempre le basi (es. `shipping → {shipment}`, `fee_payment →
{payment,order}`). `NULL`/array vuoto → **0 righe** (nessun "tutto" implicito,
evita doppio conteggio tra eventi diversi).

**Convenzione priority (SQL, doc, UI).** Numero **più basso = priorità
maggiore** (`priority 10` vince su `100`). Ordine deterministico per le regole
exclusive dello stesso `rule_group`:
`1) priority ASC · 2) specificità DESC · 3) valid_from DESC · 4) id DESC`.

---

## 3. Il lag logistico → due famiglie di CPD

### 3.1 Operational CPD (fotografia del periodo)
```
Operational CPD = costi sostenuti nel periodo / consegne avvenute nel periodo
```
- Uso: fotografia operativa/di cassa del periodo.
- **Limite dichiarato:** NON usare da solo per giudicare una campagna, perché
  numeratore e denominatore appartengono a coorti d'acquisizione diverse.
- View: `v_cpd_operational_daily`, `v_cpd_operational_monthly`.

### 3.2 Acquisition Cohort CPD (metrica principale di redditività)
Per data (o intervallo) **di acquisizione**:
1. identifica gli ordini acquisiti nella coorte;
2. assegna la spesa advertising della **stessa** coorte;
3. segue nel tempo gli esiti logistici (confermato→spedito→consegnato/reso/
   giacenza/annullato);
4. calcola il CPD della coorte man mano che gli esiti maturano.

View: `v_acquisition_cohort_daily`, `v_acquisition_cohort_summary`.

**Maturità della coorte** (`cohort_status`):
- `immature` — esiti ancora prevalentemente aperti (età < ordine-consegna).
- `partially_matured` — parte degli esiti chiusi.
- `matured` — quota di esiti aperti sotto soglia (es. < 5%).

> **Regola di confronto:** non confrontare una coorte non matura con una matura
> senza segnalarlo. Ogni confronto porta con sé `cohort_status` e
> `data_completeness`.

#### Campi `v_acquisition_cohort_daily`
`acquisition_date, cohort_age_days, ad_spend, generated_orders,
confirmed_orders, shipped_orders, delivered_orders, returned_orders,
cancelled_orders, unresolved_orders, gross_order_value, realized_revenue,
expected_revenue, delivery_rate_matured, advertising_cpd, logistic_cpd,
total_cpd, fully_loaded_cpd, profit_per_delivery, cohort_status,
data_completeness`.

`delivery_rate_matured = delivered / (delivered + returned + giacenza)`
(solo esiti maturati; esclude annullati pre-spedizione e non ancora risolti).

---

## 4. Definizioni CPD (denominatore = consegne della coorte)

Tutte per-coorte, denominatore = `delivered_orders` della coorte.

| Metrica | Numeratore |
|---|---|
| **Advertising CPD** | ad spend della coorte |
| **Logistic CPD** | fulfillment + shipping + giacenze + resi + riconsegne + fee COD logistiche |
| **Total CPD** | Advertising + fulfillment + shipping + giacenze + resi + riconsegne + fee pagamento + fee COD + packaging + altri costi variabili |
| **Fully Loaded CPD** | Total CPD + COGS effettivo dei pezzi + costi operativi allocati |

- `profit_per_delivery = realized_revenue_per_delivery − Fully Loaded CPD`.
- **No doppio conteggio** fulfillment/shipping (vedi §2).
- COGS in Fully Loaded è per-pezzo (SKU oggi assenti): `fixed_per_item` ×
  pezzi dei soli ordini spediti (il prodotto è impegnato alla spedizione).

### 4.1 Output obbligatorio di ogni metrica CPD
Ogni CPD restituisce un oggetto, non solo un numero:
```
{ amount, components_included[], missing_components[], is_estimated,
  configuration_completeness, order_data_completeness, source_freshness }
```
- `configuration_completeness` = componenti configurati / attesi (NON è
  accuratezza economica — vedi §7).
- `is_estimated` = true se usa delivery rate stimato o componenti mancanti.
- `source_freshness` = data del dato più vecchio usato (es. ultimo ad_spend).

### 4.2 CPD parziale
Se packaging/fee carta/reso/riconsegna non sono configurati:
```
Total CPD parziale — mancano: packaging, fee_payment
```
Il calcolo **non si blocca**: somma i componenti presenti e marca l'incompleto.

---

## 5. CPA massimo (per ORDINE ACQUISITO, con probabilità di consegna)

Il CPA massimo si ragiona **per ordine acquisito**, non per consegna, perché
l'advertising compra ordini, non consegne. Serve la probabilità di consegna.

### 5.1 Grandezze
- `AOV_atteso` — valore medio ordine (mix 1pz/upsell).
- `p_confirm` — confirmation rate (1 − quota annullati pre-spedizione).
- `dr` — delivery rate (consegnati / confermati-spediti maturati).
- `p_deliver = p_confirm × dr` — P(consegna | ordine acquisito).
- costi per stato: COGS e shipping/fulfillment sui **confermati/spediti**;
  giacenza sui non consegnati; fee_cod sui consegnati; fee pagamento sui
  pagati; packaging sugli spediti.

### 5.2 Formule
```
expected_revenue_per_acq   = p_deliver × AOV_atteso
expected_nonad_cost_per_acq= p_confirm × (COGS + fulfillment + shipping + packaging)
                           + p_confirm × (1 − dr) × (giacenza + riconsegna)
                           + p_deliver × (fee_cod + fee_payment)
                           + resi_attesi × costo_reso

max_cpa_breakeven      = expected_revenue_per_acq − expected_nonad_cost_per_acq
target_profit_per_acq  = p_deliver × target_profit_per_delivery
max_cpa_target_profit  = max_cpa_breakeven − target_profit_per_acq

safety_margin_eur      = max_cpa_breakeven − current_cpa
safety_margin_percent  = safety_margin_eur / max_cpa_breakeven
max_total_cpd          = max_cpa_breakeven / p_deliver   (CPD equivalente)
```
`required_delivery_rate_at_current_cpa` = il `dr` che rende
`expected_revenue − expected_nonad_cost − current_cpa = 0` (risolto numericamente).

`current_cpa = ad_spend_coorte / generated_orders_coorte`.

### 5.3 Esempio numerico documentato (ipotesi del piano ONYX)
Ipotesi (scenario, non consuntivo): AOV 47,15 € (90% × 44,90 + 10% × 67,35);
pezzi/ordine 1,10; COGS 2 €/pz → 2,20; `p_confirm` 0,85 (15% annullati);
`dr` 0,78 → `p_deliver` 0,663; shipping_cod 8,50; giacenza 12,95; fee_cod 0,50.
Packaging e fee carta **non configurati → esclusi, risultato parziale**.

```
expected_revenue_per_acq    = 0,663 × 47,15                 = 31,26
COGS su confermati          = 0,85 × 2,20                   =  1,87
shipping su confermati      = 0,85 × 8,50                   =  7,23
giacenza su non consegnati  = 0,85 × 0,22 × 12,95           =  2,42
fee_cod su consegnati       = 0,663 × 0,50                  =  0,33
expected_nonad_cost_per_acq (parziale)                      = 11,85
------------------------------------------------------------------
max_cpa_breakeven (parziale)= 31,26 − 11,85                 = 19,41
target 10 €/consegna → tgt/acq = 0,663 × 10                 =  6,63
max_cpa_target_profit       = 19,41 − 6,63                  = 12,78
```
Con `current_cpa` = 8,00 → `safety_margin_eur` = 11,41 (59% del massimo).
**Nota completeness:** mancano packaging e fee_payment → `is_estimated=true`,
`missing_components=[packaging, fee_payment]`. I valori reali saranno più bassi
del break-even parziale quando quei costi verranno configurati.

Questi numeri sono **test attesi**: le view devono riprodurli entro arrotondamento
alimentate con gli stessi input (test in §12).

---

## 6. Stato del piano (multi-fattore)

Mai da una singola percentuale. Derivato almeno da: `revenue_deviation`,
`profit_deviation`, `cash_runway`, `stock_runway`, `cpa_vs_max`, `cpd_vs_target`,
`delivery_rate`, `restock_timing`, `data_completeness`.

**Precedenza** (prima che matcha vince):
- **BROKEN** — cassa prevista < 0 senza soluzione pianificata; stock-out prima
  del restock; CPA > break-even in modo persistente; margine previsto negativo
  oltre soglia.
- **AT_RISK** — deviazione importante; runway insufficiente; CPA vicino al max;
  CPD sopra target; delivery rate sotto soglia.
- **SLIGHTLY_AT_RISK** — deviazione recuperabile senza modifiche strutturali.
- **ON_TRACK** — metriche entro tolleranza.
- **AHEAD** — obiettivi superati senza compromettere cassa/stock.
- (`PAUSED`, `COMPLETED` gestiti a mano.)

Ogni stato restituisce: `primary_cause`, `secondary_causes[]`,
`recommended_actions[]` (ognuna con `impact_eur`, `risk`, `confidence`,
`data_used[]`, `simulation_before_after`), `confidence`, `missing_data[]`.

---

## 7. Completeness & confidence (multi-dimensionale)

**Mai** ridurre l'affidabilità a una singola percentuale
`componenti configurati / attesi`: pesa uguale voci economicamente diversissime.
Ogni metrica aggregata espone **almeno** quattro dimensioni separate:

- **`configuration_completeness`** — quota di componenti di costo configurati
  (0–1). NON è accuratezza economica: 75% di componenti ≠ 75% di precisione.
- **`order_data_completeness`** — quota di dati d'ordine presenti/coerenti (es.
  SKU/COGS mancanti, stati incoerenti).
- **`cohort_maturity`** — `immature | partially_matured | matured` (per le
  metriche di coorte).
- **`overall_confidence`** — giudizio complessivo (0–1) che combina le tre sopra
  con pesi, **non** una media ingenua; documentato dove viene calcolato.

`source_freshness` — timestamp del dato più vecchio determinante (es. ultimo
`ad_spend`). Restituito accanto alle dimensioni sopra.

> Regola di presentazione: mostrare le dimensioni separate; non spacciare la
> `configuration_completeness` per accuratezza del numero.
