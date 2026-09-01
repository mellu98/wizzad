# La piramide dei bisogni, i 23 angoli, e il copy che si scrive alla fine

Due cose distinte, entrate insieme perché sono i due estremi dello stesso
lavoro: **da quale bisogno parte un'ad** e **cosa si scrive sopra quando è
finita**.

- Il catalogo sta in `lib/studio/angoli.ts` — dati e funzioni pure, 69 prove in
  `scripts/prova-angoli.ts`.
- Il copy di pubblicazione sta in `lib/studio/pubblicazione.ts` — funzione
  pura, 45 prove in `scripts/prova-pubblicazione.ts` — più la rotta
  `app/api/studio/pubblicazione/` e il pannello in fondo alla tab **Finale**.

Fonte: The Ad Angles Series (Vol. 01 paura, Vol. 02 identità, Vol. 03 podcast,
Vol. 04 listicle) e la guida sulla piramide dei bisogni applicata alle ads. Ads
reali di health, beauty e pets, con il loro tempo in aria misurato.

---

## Perché un catalogo separato dai flow

Un flow dice *in che ordine* arrivano le informazioni. Un angolo dice *a quale
bisogno* l'ad sta parlando. Sono due assi diversi e si moltiplicano: la stessa
struttura «causa nascosta → meccanismo → prova» venduta al piano del corpo è
un'ad da tre settimane; venduta al piano dell'identità è un'ad da tre anni.

Metterli nello stesso elenco avrebbe costretto a scegliere quale dei due
perdere.

---

## Il numero che tiene insieme tutto

Ordinando ads per giorni in aria esce un ordine, e non è casuale:

> più il piano è basso, più il clic è **veloce** e più **storia** devi pagare;
> più il piano è alto, più il clic è **lento** e meno devi **dimostrare**.

L'ad da 1.000 giorni al piano del corpo si compra quel tempo con due minuti di
racconto per spettatore. Quella da 921 giorni al piano dello status lo ottiene
con una riga. Non è una gerarchia di qualità: è il prezzo diverso che due piani
chiedono per la stessa longevità.

| Piano | Vende | Clic | Si logora in | Prova | Corsa più lunga |
|---|---|---|---|---|---|
| 1 Corpo | il dolore che sparisce | il più veloce | settimane | pesante | 1.985 giorni |
| 2 Sicurezza | la protezione da una minaccia | veloce | mesi | ricevute | 1.264 giorni |
| 3 Appartenenza | compagnia | medio | un anno | bassa | 1.547 giorni |
| 4 Status | essere visti | lento | oltre un anno | bassa | 995 giorni |
| 5 Diventare | la persona che sta diventando | il più lento | anni | quasi nessuna | 620 giorni |

**Il cheat code della compliance è un effetto collaterale della piramide.** I
primi due piani portano ogni regola sulle affermazioni; dal terzo in su non c'è
quasi niente da dichiarare. `rischioAccount()` lo restituisce, e non è una
metafora: è la ragione per cui un'ad da 1.547 giorni non è mai stata rivista.

---

## Quattro decisioni prese scrivendo il catalogo

### 1. Due angoli non sono bisogni: sono strati

La reazione del conduttore e l'assaggio numerato **si appoggiano** a un altro
angolo invece di reggersi da soli. Dargli un piano finto li avrebbe fatti
testare come se lo fossero — e una reazione stupita senza un meccanismo sotto è
una faccia stupita davanti al nulla.

Il loro `piano` è `null`, e una prova verifica che non compaiano mai
nell'elenco degli angoli di un piano.

### 2. La soglia di spesa non è nuova

Le guide dicono «dai a ogni hook 2–3 volte il CPA obiettivo prima di
ucciderlo». **È la stessa regola** del Control Tower: `margin_targets.kill_multiple`
(default 2) è il moltiplicatore di Poisson del brand, e a `k × CPA_target`
senza ordini la probabilità di sbagliare a spegnere è `e^(−k)`.

Riscriverla come costante avrebbe creato una seconda soglia che diverge alla
prima ritaratura. Il catalogo la cita e non la ricopia — la stessa scelta già
fatta in `nativa.ts`.

### 3. Ogni prova porta i giorni in aria, o non è una prova

Una prova che dice «Xstance, solette» non è evidenza: è un esempio. Una prova
che dice «429 giorni in aria» è il giudizio dell'asta. Una prova del catalogo
verifica che ogni campo `prova` contenga i giorni, e ne ha trovato uno che non
li aveva.

### 4. La lettura del cruscotto traduce, non decide

`lettura(sintomo, piano)` dice verso quale piano spostarsi. Non conosce nessuna
soglia: le soglie restano di chi guarda il cruscotto e del Control Tower. Ai
bordi si ferma invece di inventare un piano — sopra il quinto non c'è niente, e
a chi è già sui piani condivisibili non si consiglia di andarci.

---

## I quattro archi, e i quattro flow

Ogni arco è entrato nel catalogo del framework come flow, con le sezioni che
mancavano — **dodici sezioni nuove, e nessuna è un sinonimo di una che c'era**:

| Arco | Flow | Le sezioni nuove |
|---|---|---|
| Paura | `paura_agency` | `non_e_colpa_tua` |
| Identità | `identita_rituale` | `specchio`, `rituale`, `appartenenza` |
| Podcast | `podcast_origliato` | `drop_in`, `fatto_che_autorizza`, `reazione`, `atterraggio_morbido` |
| Listicle | `listicle_feeder` | `il_conteggio`, `la_lacuna`, `assaggio`, `vendi_il_clic` |

`paura_agency` si distingue da `root_cause_story`, che già c'era, su due punti
che sono tutta la differenza fra un'ad d'ansia e un'ad che vende: **c'è il
trasferimento di colpa** (prima della metà — il vincitore da 429 giorni lo fa al
28%), e **si chiude sul controllo** invece che sullo sconto.

La piramide compare anche in pagina, su `/studio/framework`: cinque colonne, un
piano ciascuna, con i suoi angoli e il suo canovaccio.

---

## Il copy di pubblicazione — testo, titolo, descrizione

### Perché solo a lavoro finito

Il gate non è prudenza, è correttezza. Su un'ad a metà il copione può ancora
cambiare, e un testo principale scritto su una battuta che poi viene riscritta
promette una cosa che l'ad non dice più. Il caso peggiore non è il testo
sbagliato: è il testo **giusto su un'ad diversa**, che nessuno rilegge perché è
già stato approvato.

Lo stato lo calcola `stato-ad.ts`, che è già la verità su «a che punto è»: una
seconda definizione di «completa» sarebbe divergente al primo ritocco. E il
cancello si rivaluta **sul database** anche quando l'azione è «scrivi» — un
client può dire che l'ad è pronta, una funzione pura no.

Il caso che il gate esiste per prendere non è quello ovvio: è un'ad con tutte le
clip in cui una parla ancora al copione di prima (`status = 'ritocco'`). Da
fuori sembra finita.

### Perché due varianti e non cinque

Per un test pieno Meta ne vuole cinque, e sui formati nativi il metodo è
esattamente quello: cinque hook, stesso corpo. Ma lì il corpo è **testo**, e un
hook nuovo si attacca a un corpo che non cambia. Qui il corpo è **l'ad girata**:
entrambe le varianti devono descrivere quelle clip, e le direzioni d'attacco
davvero diverse che una singola ad regge sono poche.

Due che entrano da due porte diverse valgono più di cinque che dicono la stessa
cosa con parole girate — e `controllaVarianti()` **si rifiuta di consegnare la
seconda versione della prima**.

### Il controllo che conta è fra le due, non su una

Titolo troppo lungo e CTA in apertura si vedono a occhio. Due testi che si
somigliano al 90% si vedono **sul cruscotto fra una settimana**, quando hanno lo
stesso CPA e non si capisce perché. Per questo:

- somiglianza dei due testi ≥ 0,65 → si ferma. La soglia sta fra quella del
  ritocco di una variante d'ad (0,72) e quella dei desideri gemelli (0,6):
  qui si confrontano testi lunghi, dove Dice sale da solo;
- **stessa porta dichiarata** → si ferma. Due varianti dalla stessa porta non
  sono un test.

### Il brief è deterministico

`briefDaAd()` monta il contesto dall'ad senza nessuna scelta creativa: scene
ordinate per `idx` (non per l'ordine in cui il database le restituisce),
battute vuote scartate dal copione ma i loro secondi contati, percorso di
vendita senza ripetizioni consecutive. La stessa ad produce sempre lo stesso
brief — ed è ciò che permette di rifare il copy e attribuire la differenza al
modello invece che a un contesto cambiato sotto.

Il modello non inventa l'apertura: la **estrae**. Riceve il copione montato, il
percorso sezione per sezione, l'angolo del progetto e le parole del cliente
dalla Bibbia. E quello che torna passa dallo stesso controllo di qualunque cosa
arrivi dal browser — **il modello non ha più autorità del client**.

### Un difetto trovato verificando, non leggendo

I percorsi della Bibbia che il prompt legge erano scritti a mente:
`02-cliente/voce`, `02-cliente/avatar`. **Nel database non esistono**: la
Bibbia usa `02-avatar/linguaggio`, `02-avatar/pain-points`,
`02-avatar/gap-emotivo`.

Un percorso inventato non fallisce. Torna vuoto, e il modello scrive lo stesso —
con le proprie parole al posto di quelle del cliente, che è esattamente il
difetto che quel blocco esiste per evitare. È la stessa famiglia di
`audit-colonne.py`: TypeScript non guarda dentro le stringhe, e la funzione non
esplode — mente.

Stessa passata: `studio_scenes.progetto_id` non esiste, la colonna è
`project_id`.

### I limiti dei campi

Il titolo sta sotto i **30 caratteri** e la descrizione sotto i **30**: non sono
limiti duri — la piattaforma accetta di più e taglia — sono la lunghezza oltre
la quale sul feed mobile il testo **non si vede**, che è peggio di non averlo
scritto, perché sul cruscotto sembra ci sia.

Per il testo principale **non si dichiara nessun numero**: dove esattamente Meta
tagli cambia con il dispositivo e con la lingua. Si restituiscono le **prime tre
righe**, che sono l'unica parte che quasi tutti leggeranno, e si guardano.

Da lì la regola più dura del pannello: **una CTA nelle prime tre righe ferma la
consegna**. È l'unico spazio garantito, e spenderlo per dire «compra ora» a chi
non ha ancora nessun motivo per farlo è il modo più caro di sprecarlo.
