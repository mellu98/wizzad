# Framework «Doppia un video» — carichi, tradotto esce

Il quinto framework dello Studio, accanto a podcast, autority, voce fuori
campo e la strada corta. Si carica un video che esiste già e ne esce lo stesso
video in un'altra lingua: voce nuova, sottotitoli nuovi, testo inciso coperto.

Codice: `lib/studio/doppiaggio.ts` — **funzione pura**, 60 prove in
`scripts/prova-doppiaggio.ts`.

**È il framework più economico dello Studio, e la ragione è tecnica: non
genera nessuna clip.** Il video ce l'hai. Si rifà solo la voce — ElevenLabs,
abbonamento flat, non tocca il tetto AI — e si ridisegnano i sottotitoli in
montaggio. Un'ad da zero costa 5,64 € di mediana misurata; qui il costo di
generazione è **zero**, e diventa 0,36 € a clip solo se si sceglie il
lip-sync.

---

## La catena

```
carichi il video
   │
   ├─ 0. che video è?          ← misura, costa zero, e impedisce il disastro
   │     · c'è una voce, o è solo musica?
   │     · dov'è il testo inciso, e si muove?
   │     · il fondo del fotogramma è libero?
   │
   ├─ 1. trascrizione          ← Scribe, tempi di OGNI parola
   ├─ 2. blocchi               ← si spezza dove la voce respira
   ├─ 3. traduzione            ← transcreazione, col budget parole della lingua
   ├─ 4. tenuta                ← la battuta ci sta nella finestra? ← IL PASSO CHE SALVA
   ├─ 5. voce                  ← ElevenLabs, un blocco per volta
   ├─ 6. copertura             ← decisa su quello che il video è davvero
   ├─ 7. sottotitoli           ← testo nuovo, finestre nuove
   └─ 8. pacchetto Remotion    ← il render lo fa la macchina che ce l'ha già
```

Il passo 4 è quello che rende il framework utilizzabile. Senza, si scopre al
render che la voce francese continua mentre l'inquadratura è già cambiata.

---

## Il passo zero, e perché esiste

Questa parte non era nel progetto iniziale. È nata provando il framework su
un'ad vera — **NØRD BODY, anti-cellulite, 27,9 s, 720×1280** — e scoprendo che
la catena, così com'era, avrebbe consegnato una traduzione di niente.

### Verifica 1 — c'è una voce da doppiare?

| Misura | Valore | Cosa dice |
|---|---|---|
| Energia sotto i 200 Hz | **75,3%** | un parlato non ha quasi nulla lì |
| Energia in 300–3400 Hz *(banda del parlato)* | **12,6%** | dovrebbe essere la maggioranza |
| Tempo sotto la soglia di silenzio | **0,6%** | un parlato di 28 s ne ha il 15–30% fra una frase e l'altra |
| Periodicità più forte | ogni 0,47 s = **128 BPM** | è un tempo musicale |

**Quel video non ha parlato: è una base musicale con testo a schermo.**
Trascriverlo avrebbe prodotto parole inventate, doppiate e consegnate come
traduzione — l'errore peggiore possibile, perché sembra funzionare.

Due misure e servono entrambe (`haParlato`): una voce su un tappeto musicale
ha i bassi alti, una canzone recitata ha le pause. Insieme non si smentiscono.

### Verifica 2 — dov'è il testo inciso?

Misurato su 56 fotogrammi, due al secondo:

| Fascia del fotogramma | Quanto spesso contiene testo |
|---|---|
| 0–20% | 5% |
| 20–30% | 20% |
| **30–40%** | **43%** |
| 40–50% | 21% |
| 50–70% | ~30% |
| 70–80% | 18% |
| **80–100%** | **0%** |

**Non c'era nessuna fascia di sottotitoli.** Il testo stava fra il 20% e l'80%
dell'altezza, e il **fondo del fotogramma era libero il 100% del tempo**. Una
fascia che avesse coperto tutto sarebbe stata il **72% del video**.

E ne segue il risultato migliore possibile: **non si copre niente.** I
sottotitoli nuovi vanno in basso, dove il fotogramma è già libero
(`fondoLibero`).

---

## Le quattro risposte alla domanda «come lo copro»

`comeCoprire()` non è una preferenza: è la lettura di quello che il video è.
Tutte e quattro le risposte sono uscite provando, non ragionando.

| Caso | Risposta | Risultato |
|---|---|---|
| Non c'è testo lì sotto | **`niente`** | i sottotitoli nuovi vanno dove è libero |
| Testo su fondo pieno *(pillola, barra, card)* | **`sostituisci`** | si ridisegna lo stesso fondo col testo nuovo: **indistinguibile** |
| Testo nudo e fermo sul girato | **`fascia`** | serve opacità **piena**, e costa fotogramma |
| Testo nudo e **animato** | **`impossibile`** | una copertura ferma non segue un testo che scorre |

### Le due regole che sono costate quattro rese per essere scoperte

**1. Una fascia semitrasparente non copre: attenua.** All'82% di opacità
l'inglese sotto si legge ancora. Coprire vuol dire coprire — opacità piena — e
una fascia opaca nasconde anche il girato. Il costo si dichiara in percentuale
di fotogramma, non si nasconde.

**2. Il testo si muove.** In un'ad social il testo entra in dattilografia,
scorre, cambia posizione. Una copertura statica lo prende all'inizio e lo
perde a metà clip. Non è un difetto da correggere allargando il riquadro: è
una proprietà del materiale, e va dichiarata prima.

Sull'ad provata: **le sei pillole bianche si sono sostituite in francese in
modo indistinguibile dall'originale**; i due testi nudi hanno richiesto una
fascia nera opaca sul 17% del fotogramma; il testo animato in dattilografia
non si è coperto in nessuna delle quattro passate.

---

## La tenuta: la battuta tradotta ci sta?

```
capienza(finestra, lingua) = quante parole di QUELLA lingua entrano
sforo = parole della traduzione − capienza
```

La densità di ogni lingua è già in `lib/lingue.ts` ed è già misurata:
inglese 1,0 · francese 0,85 · italiano 0,80 · **tedesco 0,72**. Tradurre
dall'inglese al tedesco significa mettere in dieci secondi un parlato che ne
vorrebbe quattordici.

Il rimedio proposto è **il meno dannoso fra quelli davvero disponibili**:

| Rimedio | Quando | Costo |
|---|---|---|
| **`allunga`** | c'è silenzio dopo | zero, e non si sente |
| **`stringi`** | sfora poco *(≤15%)* | millesimi: è testo |
| **`accelera`** | resta sotto l'8% | si sente appena |
| **`spezza`** | nient'altro basta | il blocco va diviso |

**Non esiste il rimedio «taglia la battuta»**: quello che si taglierebbe è
argomento che il copy aveva deciso di dire.

---

## Il lip-sync è una scelta, e ha una regola

Senza lip-sync le labbra restano quelle della lingua di partenza. È gratis, e
va benissimo su voce fuori campo, mani, b-roll e prodotto.

**Su un volto che parla in primo piano si vede** — ed è la stessa regola già
scritta nel framework podcast: una bocca che si muove su una voce non sua
butta l'ad. Col lip-sync costa **0,36 € a clip**, misurati su 15 generazioni
consolidate.

Il piano lo dichiara sempre, e non lo decide al posto tuo.

---

## Cosa serve per farlo «serio», e cosa manca davvero

Provando è emerso che **il pezzo difficile non è la catena: è trovare il testo
sul fotogramma.**

Un rilevatore a gradiente — bordi netti = testo — è economico e **non
funziona**: sull'ad provata ha segnalato il flacone del prodotto, il contorno
delle gambe e gli infissi della finestra insieme al testo. Un rilevatore a
colore che cerca le pillole quasi-bianche invece **funziona bene**, ma prende
solo il testo che ha un fondo.

La strada seria è quella che il sistema **già usa da un'altra parte**: la
lettura dell'immagine con un modello di visione, la stessa chiamata che nel
Brandtracker e nelle statiche legge com'è composta un'ad di riferimento. Torna
il testo, la posizione, il ruolo e se ha un fondo — cioè esattamente i quattro
dati che `comeCoprire()` chiede.

Il costo è quello già misurato per quella chiamata, e si paga **una volta per
fotogramma-chiave**, non per fotogramma: i punti in cui il testo cambia si
trovano prima, con un confronto fra fotogrammi che costa zero.

### Da fare, in ordine

1. **il rilevatore dei cambi di testo** — confronto fra fotogrammi, nessun
   modello, costa zero. Sull'ad provata ha trovato 12 istanti di cambio;
2. **la lettura del fotogramma-chiave** col modello di visione già in uso;
3. **la rotta** `/api/studio/doppia` e la pagina `/studio/nuovo/doppia`;
4. **il pacchetto Remotion** con la fascia e i sottotitoli: il livello dei
   sottotitoli esiste già, va aggiunto solo il rettangolo di copertura;
5. **il caso «non c'è parlato»**, che non è un errore ma un'altra funzione:
   tradurre il testo a schermo invece della voce. Sull'ad provata è l'unica
   cosa che aveva senso fare, ed è stata fatta.
