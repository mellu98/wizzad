# Control Tower — CPA target, soglie e decisioni sulle ads

Documento di progetto. Definisce **come interpretare i dati**, **quali formule**
usare e **cosa costruire**, in quest'ordine. Le formule qui dentro sono la
fonte di verità: la logica economica vive nelle view SQL, il frontend non
ricalcola nulla (come da `docs/metrics-spec.md`).

Stato: piano approvato dal CEO, non ancora implementato.

---

## 0. Il problema, detto bene

Chi vende in COD ha tre numeri che non coincidono mai, e li confonde:

1. il CPA che dice Meta;
2. il costo reale per acquisire un ordine;
3. il costo reale per acquisire un ordine **che poi viene pagato**.

Il terzo è l'unico che paga le bollette, ed è quello che si vede più tardi —
tre, sette, dieci giorni dopo, quando il corriere consegna o il pacco torna
indietro. Nel frattempo bisogna decidere se staccare un'ad **oggi**.

Non è un problema di dashboard: è un problema di **soglia**. Se sai qual è il
CPA massimo che ti lascia il margine che vuoi, ogni decisione diventa un
confronto fra due numeri. Se non lo sai, guardi il ROAS di Meta e speri.

Questo documento costruisce quella soglia dai dati reali e ci appoggia sopra
un motore di decisione.

---

## 1. L'unità di misura: l'ordine acquisito

Meta ti vende **ordini acquisiti**. Il COD ti paga sugli **ordini consegnati**.

Tutto va normalizzato per ordine acquisito, perché è l'unica unità che l'ad
può comprare. La resa della consegna non è una nota a piè di pagina: è dentro
la soglia.

Concretamente: se su 100 ordini acquisiti ne consegni 51, il fatturato reale
per ordine acquisito è già al netto dei 49 che non hanno pagato — e i costi
per ordine acquisito includono già le spedizioni bruciate, le giacenze e i
resi di quei 49.

Questo è il motivo per cui **non si divide la spesa di oggi per le consegne di
oggi**: sono coorti diverse. Il principio è già scritto in `metrics-spec.md` §5
e qui vale identico.

---

## 2. Le formule

### 2.1 Aggregati di coorte (finestra mobile, default 60 giorni)

Dalla view esistente `v_order_economics`, su ordini con `acquisition_date`
nella finestra:

```
n_acq       = numero ordini acquisiti
R_acq       = Σ realized_revenue      / n_acq     -- fatturato reale per ordine acquisito
Cvar_acq    = Σ total_non_ad_cost     / n_acq     -- costi variabili per ordine acquisito
CM_acq      = Σ contribution_margin_before_ads / n_acq
AOV_lordo   = Σ gross_order_value     / n_acq     -- serve per il ROAS che vede Meta
delivery_rate = Σ is_delivered / Σ is_terminal    -- solo su ordini terminali
```

`Cvar_acq` contiene già tutto: COGS, spedizione, fee COD, fee carta, giacenza,
riconsegna, reso, fulfillment, packaging, altri variabili. Non va ricostruito
a mano: la view lo fa già ed espone anche cosa manca (`missing_components`).

### 2.2 Costi fissi per ordine

```
Cfix_giorno = v_recurring_daily (abbonamenti, tool, agenzia, magazzino)
            + manual_costs del giorno
Cfix_acq    = Σ Cfix_giorno nella finestra / n_acq
```

Ogni ordine deve pagare la sua fetta di abbonamenti. Se non lo fai, il margine
netto che leggi è un margine di contribuzione travestito.

### 2.3 CPA target — la formula centrale

Con margine netto obiettivo `m` (default **0,25**, modificabile), calcolato
sul fatturato realmente incassato:

```
margine_netto_per_ordine = R_acq − Cvar_acq − Cfix_acq − CPA
m = margine_netto_per_ordine / R_acq

  ⇒  CPA_target    = R_acq × (1 − m) − Cvar_acq − Cfix_acq
  ⇒  CPA_breakeven = R_acq − Cvar_acq − Cfix_acq            (m = 0)
```

Due numeri, non uno. Il break-even è il **muro**: oltre quello si perde
denaro. Il target è l'**obiettivo**: fra i due si sopravvive senza crescere.

### 2.4 Le stesse soglie tradotte in linguaggio Meta

Meta ragiona sul valore dell'ordine al momento dell'acquisto, non
sull'incassato. Quindi:

```
ROAS_target_meta    = AOV_lordo / CPA_target
ROAS_breakeven_meta = AOV_lordo / CPA_breakeven
```

E la scomposizione del funnel, per sapere **quali numeri aspettarsi** invece di
guardare il CPA a cose fatte:

```
CPA = CPM / (1000 × CTR_link × CVR)

  ⇒  (CTR × CVR)_target = CPM_osservato / (1000 × CPA_target)
```

Il prodotto `CTR × CVR` è il vincolo vero. Lo si spacca in un CTR target e un
CVR target usando la **mediana storica del brand** come punto di ripartizione:
così i due target sono realistici per te, non presi da un blog americano.

### 2.5 Esempio reale (ONYX, ultimi 60 giorni, dati veri al 28/07/2026)

| Voce | Valore |
|---|---|
| Ordini acquisiti | 165 |
| Ordini terminali | 146 |
| Consegnati | 75 → **delivery rate 51,4 %** |
| Con giacenza | 18 (10,9 %) |
| AOV lordo | 47,21 € |
| Fatturato realizzato | 3.547,10 € → **R_acq 21,50 €** |
| Costi non-ads | 1.237,75 € → **Cvar_acq 7,50 €** |
| Costi fissi | **non configurati** → Cfix_acq 0,00 € |

```
CPA_breakeven = 21,50 − 7,50 − 0,00 = 14,00 €
CPA_target@25% = 21,50 × 0,75 − 7,50 − 0,00 = 8,63 €
ROAS_target_meta = 47,21 / 8,63 = 5,47×
CPA reale attuale = 1.224,43 € spesa / 165 ordini = 7,42 €  → dentro target
```

Due cose che questo esempio dice subito, e che oggi nessuna pagina dice:

- il CPA target **sembra** comodo solo perché i costi fissi sono a zero: la
  tabella `recurring_costs` è vuota. Appena ci metti abbonamenti e fee, la
  soglia scende. Va riempita prima di fidarsi del numero;
- con una delivery rate del 51,4 % stai buttando quasi metà degli ordini che
  paghi. È **la** leva.

### 2.6 Sensibilità — dove conviene davvero lavorare

`CPA_target` va mostrato come superficie, non come numero singolo:

| Leva | Variazione | Effetto su CPA_target |
|---|---|---|
| Delivery rate | +5 pt | R_acq sale proporzionalmente → soglia molto più larga |
| AOV | +5 € | soglia più larga, ma meno del delivery rate |
| Giacenze | −5 pt | Cvar scende |
| COGS | −1 € | soglia +1 € circa |

Il messaggio operativo: **cinque punti di consegna valgono più di qualsiasi
ritocco alla creatività.** La tabella lo deve rendere ovvio a colpo d'occhio.

---

## 3. I tre CPA, e cosa significa il divario fra loro

Questa è la parte "interpretare meglio i dati". Vanno mostrati insieme, sempre:

| # | Nome | Formula | Cosa misura |
|---|---|---|---|
| 1 | **CPA Meta** | spesa / acquisti dichiarati da Meta | quello che dice il gestionale ads |
| 2 | **CPA reale acquisito** | spesa / ordini attribuiti (Track'em) | il costo vero di un ordine |
| 3 | **CPA consegnato** | spesa coorte / consegnati di quella coorte | il costo vero di un ordine *pagato* |

Le distanze hanno un significato diagnostico preciso:

- **1 ≠ 2 → problema di tracciamento.** Meta modella, deduplica male o si
  attribuisce ordini che non ha portato. Si aggiusta con Track'em, non
  cambiando le ads.
- **2 ≠ 3 → problema di logistica o di qualità del lead.** Gli ordini
  arrivano ma non si consegnano. Si aggiusta sul corriere, sulla conferma
  ordine, o **sulla creatività che promette troppo**.

Chiamare per nome quale dei due divari sta sanguinando è metà del lavoro.

---

## 4. Il motore di decisione: quando staccare un'ad

### 4.1 Il principio

Non si stacca un'ad perché "va male oggi". Si stacca quando la spesa accumulata
è abbastanza da dire che sta andando male **con una probabilità che accettiamo
di sbagliare**, dichiarata.

Le conversioni sono eventi rari: si modellano con Poisson. Se un'ad fosse
esattamente al CPA target, spendendo `k × CPA_target` ci aspetteremmo `k`
conversioni, e la probabilità di vederne zero è `e^(−k)`.

| Spesa accumulata | Conversioni attese se fosse in target | P(zero conversioni) |
|---|---|---|
| 1 × CPA_target | 1 | 37 % |
| 2 × CPA_target | 2 | **13,5 %** |
| 3 × CPA_target | 3 | 5 % |

Staccare a 2× significa accettare di uccidere per sbaglio un'ad buona nel 13,5 %
dei casi. È un numero difendibile e va **scritto nell'interfaccia**, non nascosto.

### 4.2 I cinque verdetti

Per ogni ad / adset / campagna, su una finestra configurabile (default 7 giorni):

| Verdetto | Condizione | Azione |
|---|---|---|
| **IN ATTESA** | spesa < 1 × CPA_target | Non decidere. Serve dato. |
| **STACCA** | spesa ≥ 2 × CPA_target **e** 0 ordini | Spegni. Rischio d'errore 13,5 %. |
| **STACCA** | limite superiore del CPA (Poisson 90 %) peggiore del break-even | Statisticamente perde soldi. |
| **MODIFICA** | CPA fra target e break-even | Non perde, non arriva. Vedi §4.3. |
| **SCALA** | CPA < target, volume sufficiente, delivery rate in linea | Alza budget del 20-30 %, non di più. |

Guardia trasversale — **fatica creativa**: frequenza > 2,5 con CPA in salita su
3 giorni ⇒ non è un'ad da staccare, è un'ad da rinfrescare. Sostituire la
creatività, tenere l'adset.

### 4.3 MODIFICA — quale leva, detto dal sistema

Quando un'ad sta in mezzo, il sistema deve dire *cosa* è rotto confrontando i
suoi numeri con la mediana del brand:

| Sintomo | Diagnosi | Azione |
|---|---|---|
| CTR sotto la mediana | l'annuncio non ferma nessuno | creatività / hook |
| CTR ok, CVR sotto la mediana | la pagina non converte | landing, offerta, prezzo |
| CPM molto sopra la mediana | pubblico o asta sbagliati | targeting, posizionamenti |
| **delivery rate dell'ad sotto la media** | porta lead di bassa qualità | creatività che promette troppo, o pubblico sbagliato per il COD |

L'ultima riga è la ragione per cui questo sistema esiste. Un'ad con CPA 12 € e
55 % di consegna è **peggiore** di una con CPA 15 € e 80 % di consegna, e nessun
gestore ads te lo dirà mai. Solo incrociando attribuzione e stati COD si vede.

### 4.4 Il quadro di oggi

Serve una vista "adesso", separata dalle coorti:

- spesa di oggi, ordini di oggi, CPA di oggi contro la soglia;
- proiezione di fine giornata sul ritmo corrente;
- **quanto puoi ancora spendere oggi restando in target** — il numero che
  serve davvero alle sei di sera;
- ads attive contro ads in pausa, con la spesa in gioco per ciascuna.

Il CPA di oggi è rumoroso per costruzione: va mostrato con la sua incertezza,
non come verità.

---

## 5. Cosa manca nei dati (bloccante, da fare per primo)

| # | Buco | Conseguenza oggi | Fix |
|---|---|---|---|
| 1 | **Meta è ingerito solo a livello account** (`campaign_id = '_all'`, un'unica riga) | impossibile qualsiasi decisione per ad; anche la tabella campagne di Track'em resta vuota | ingestione a livello ad con insights e stato entità |
| 2 | `recurring_costs` **vuota** | il CPA target è ottimista: nessun costo fisso allocato | UI per abbonamenti/fee/magazzino |
| 3 | parametri UTM non ancora sulle ads | l'attribuzione sa "Meta" ma non quale ad | già documentato in `/trackem/setup` |
| 4 | nessun costo di stock/giacenza magazzino | Cvar sottostimato | categoria dedicata in `cost_components` |

Il punto 1 è la fondazione: senza, tutto il resto è teoria.

---

## 6. Cosa costruire

### 6.1 Schema

**Tabelle nuove**

- `meta_entities` — anagrafica: `entity_id`, `level` (campaign/adset/ad),
  `name`, `status`, `effective_status`, `parent_id`, `campaign_id`,
  `adset_id`, `created_time`, `updated_at`. Chiave naturale `(brand, entity_id)`.
- `meta_insights_daily` — `(brand, date, ad_id)` chiave naturale; `adset_id`,
  `campaign_id`, `impressions`, `clicks`, `link_clicks`, `spend`, `reach`,
  `frequency`, `meta_purchases`, `meta_value`. Upsert idempotente.
- `margin_targets` — `(brand)` unico; `target_net_margin` (default 0.25),
  `lookback_days` (60), `decision_window_days` (7), `kill_multiple` (2.0),
  `updated_at`. È l'unico posto dove il CEO cambia gli obiettivi.

`ad_spend_daily` resta invariata per non rompere il P&L esistente; viene
alimentata come aggregato derivato dalle insights.

**View nuove** — qui vivono i numeri, mai in tabella

- `v_unit_economics` — per brand e finestra: `n_acq`, `R_acq`, `Cvar_acq`,
  `CM_acq`, `AOV_lordo`, `delivery_rate`, `giacenza_rate`, `Cfix_acq`,
  `confidence`, `missing_components`.
- `v_cpa_target` — `cpa_breakeven`, `cpa_target`, `roas_target_meta`,
  `roas_breakeven_meta`, `ctr_cvr_target`, più la scomposizione voce per voce.
- `v_cpa_sensitivity` — CPA target al variare di delivery rate e AOV.
- `v_ads_daily` — insights + ordini attribuiti + consegnati per ad e giorno,
  con `cpa_meta`, `cpa_reale`, `cpa_consegnato`, `delivery_rate_ad`.
- `v_ads_window` — la stessa cosa aggregata sulla finestra di decisione.
- `v_today_pace` — spesa e ordini di oggi, ritmo, budget residuo in target.

### 6.2 Logica

- `dashboard/lib/ads/verdict.ts` — funzione **pura**, senza I/O: prende la riga
  di `v_ads_window` più le soglie e restituisce `{ verdetto, motivo, azione,
  leva, rischio_errore }`. Pura perché deve essere testabile riga per riga: è
  la funzione che spegne le ads, non può essere un misto di query e giudizio.
  Include il calcolo Poisson.
- `dashboard/lib/ads/meta-sync.ts` — ingestione ad-level, idempotente,
  con fallback CSV come da regole del repo.
- Il verdetto **non viene mai scritto in tabella**: si ricalcola. Un verdetto
  salvato è un verdetto scaduto.

### 6.3 Interfaccia

**`/analisi/soglie` — la pagina delle soglie**
- tre numeri grandi: break-even, target, ROAS target Meta;
- slider del margine obiettivo (default 25 %), salvato in `margin_targets`;
- la scomposizione completa: da 21,50 € di incassato per ordine a 8,63 € di
  soglia, riga per riga, così si vede *dove* se ne vanno;
- tabella di sensibilità (§2.6);
- confidence e componenti mancanti, con link a dove configurarli.

**`/analisi/ads` — il semaforo**
- una riga per ad: stato, spesa, ordini, i tre CPA, delivery rate dell'ad,
  CTR, CPM, frequenza, **verdetto + motivo in una riga + azione**;
- ordinata per soldi in gioco, non alfabeticamente;
- filtri: solo attive · solo da decidere · tutte;
- badge onesto quando l'attribuzione copre meno del 60 % degli ordini:
  "verdetto basato sui dati Meta, non sugli ordini reali".

**`/` (dashboard) — il riquadro di oggi**
- CPA oggi contro soglia, proiezione, budget residuo spendibile in target.

**Costi fissi** — form in `/finance` per `recurring_costs` (nome, categoria,
importo, periodicità, da/a). Senza questo il CPA target resta ottimista.

### 6.4 Hermes

- tool `leggi_soglie` e `leggi_ads` (sola lettura) sull'executor;
- agente specialista **ads-analyst** sotto `marketing-manager`: legge i
  verdetti, scrive un report di una riga per ad e **deposita le azioni come
  proposte**, non le esegue;
- mettere in pausa un'ad resta un'azione umana, o passa dal Centro
  Approvazioni. È una decisione che costa soldi in entrambe le direzioni.
- alert quando un'ad supera 2× CPA target senza ordini, o quando la delivery
  rate di un'ad scende sotto la media di 15 punti.

---

## 7. Piano di esecuzione

| Fase | Cosa | Perché in quest'ordine |
|---|---|---|
| **0** | Migration: `meta_entities`, `meta_insights_daily`, `margin_targets` + ingestione Meta ad-level + backfill 90 giorni | senza dati per ad non esiste nessuna decisione |
| **1** | View `v_unit_economics`, `v_cpa_target`, `v_cpa_sensitivity` + pagina `/analisi/soglie` + form costi ricorrenti | la soglia è il prerequisito di tutto il resto |
| **2** | View `v_ads_daily`, `v_ads_window` + `lib/ads/verdict.ts` con i test dei casi limite | il motore, con la sua logica isolata e verificabile |
| **3** | Pagina `/analisi/ads` + riquadro "oggi" in dashboard + voce in sidebar | dove si prendono le decisioni |
| **4** | Tool Hermes, agente ads-analyst, alert | l'automazione arriva dopo che i numeri sono giusti |
| **5** | Verifica: typecheck, build, view controllate su dati reali, confronto CPA target calcolato contro calcolo a mano | niente si dichiara fatto senza prova |

**Ordine non negoziabile**: 0 prima di 1, 1 prima di 2. Costruire il semaforo
prima della soglia significa colorare le righe a caso.

---

## 8. Cose che questo sistema non deve fare

- **Non spegne ads da solo.** Propone, con il numero e il rischio d'errore.
- **Non inventa i costi mancanti.** Se `recurring_costs` è vuota lo dice e
  abbassa la confidence, non mette una stima.
- **Non presenta un indizio come una certezza.** Un verdetto su 3 ordini
  attribuiti resta "IN ATTESA", anche se il CPA sembra bellissimo.
- **Non scrive valori calcolati in tabella.** Soglie e verdetti si ricalcolano
  sempre dalle view, come tutto il P&L.
