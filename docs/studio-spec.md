# Studio — la fabbrica creativa di Jarvis (modello MaxFusion)

Come è impostata la produzione di ads AI dentro Jarvis, e chi fa cosa.

Stato: fase 1 implementata (schema, budget, provider KIE, MCP). L'interfaccia
storyboard interna è minima: per ora si guida da Claude Desktop via MCP.

---

## 1. Cosa fa MaxFusion, tradotto

Dal tutorial, il flusso è questo:

| Passo MaxFusion | Cosa succede davvero |
|---|---|
| **CopyLab**: trascini un'ad vincente | trascrizione + individuazione dei cambi scena |
| Marchi i **key frame** | ogni cambio inquadratura diventa un'immagine di riferimento |
| I frame vanno nella **image library** | libreria asset del progetto |
| **Banana Clone** su un frame | rigenera la stessa composizione con l'AI (Nano Banana), con il tuo prodotto |
| **Storyboard**: una card per scena | start frame, end frame, speech, prompt di regia, modello, formato, durata |
| **Choose voice** o clona voce | voce coerente su tutte le scene (ElevenLabs) |
| **Generate all** | ogni scena diventa una clip |
| Export → montaggio | musica, transizioni, zoom |

Il motivo per cui funziona non è il modello video: è che **ogni scena parte da
un'immagine di riferimento**. La coerenza non viene dal prompt, viene dal frame.
È esattamente il principio su cui costruiamo.

---

## 2. Come lo impostiamo qui

La differenza rispetto a MaxFusion è che noi abbiamo tre cose che loro non
hanno: **la Bibbia del brand**, **i dati reali di vendita** e **le soglie**.
Quindi non partiamo da "ricrea questa ad", ma da "questo angolo sta pagando,
questa inserzione è morta, produci la prossima".

### Le entità

- **`studio_avatars`** — il personaggio. Nome, descrizione, **immagini di
  riferimento bloccate**, seed, voce. È l'entità che garantisce che l'avatar sia
  lo stesso in tutte le clip e in tutte le campagne. Non è un parametro di
  prompt: è un record versionato, come una sezione della Bibbia.
- **`studio_projects`** — l'ad. Angolo, brief, formato, avatar, voce, eventuale
  ad di riferimento da cui è stata derivata.
- **`studio_scenes`** — lo storyboard. Una riga per scena: `beat`, `speech`,
  `prompt` di regia, immagine iniziale e finale, durata, clip risultante.
- **`studio_assets`** — la libreria: ogni immagine, frame, clip e audio, con il
  prompt e il modello che l'hanno prodotta.
- **`studio_jobs`** — la coda. Ogni generazione è un job asincrono con costo
  stimato e costo reale.

### I beat, non "le scene a caso"

Uno storyboard vuoto è un invito a improvvisare. La struttura di default è
quella che funziona nel COD italiano:

`hook → problema → agitazione → dimostrazione → prova → offerta → cta`

Sette beat, ognuno una scena da 8 secondi. Il modello può accorpare o saltare,
ma deve dichiararlo.

---

## 3. Il budget AI — un rubinetto separato da Meta

`ai_budget.daily_cap` è un tetto **giornaliero in euro**, staccato dalla spesa
pubblicitaria. Meta compra clic; questo compra lavoro.

Il meccanismo non è "conta quanto hai speso", è **prenota prima di spendere**:

1. prima di lanciare un job, si scrive una riga `ai_spend` in stato `reserved`
   con il costo stimato;
2. se il residuo di oggi non copre la stima, **il job non parte** — nessun
   "poco sopra";
3. a job finito la riga passa a `settled` con il **costo reale** (KIE
   restituisce `creditsConsumed`);
4. se il job fallisce la prenotazione viene **rilasciata**: un errore non deve
   consumare budget.

`v_ai_budget_today` espone tetto, prenotato, speso e residuo. È la view che
guarda sia l'interfaccia sia l'MCP prima di ogni generazione.

`autonomous = false` (default) significa che i job vanno lanciati da te o da
Claude su tua richiesta. Messo a `true`, il ciclo autonomo potrà lavorare da
solo dentro il tetto.

---

## 4. Chi orchestra: il tuo Claude, via MCP

Il modello mentale è questo:

```
Claude Desktop  →  MCP  →  Jarvis  →  KIE / Higgsfield
  (il regista)              (lo studio)   (le mani)
```

- **Claude Desktop** ragiona: sceglie l'angolo guardando dati e Bibbia, scrive
  lo script, decide i beat, giudica i risultati. Il ragionamento lo paga il tuo
  abbonamento, non il budget API di Jarvis.
- **Jarvis** è lo studio: conserva avatar, progetti, storyboard e asset, tiene
  il conto dei soldi, e sa parlare con i provider.
- **KIE / Higgsfield** sono le mani: generano immagini e video quando gli
  arrivano istruzioni già formate.

Claude non deve sapere come si chiama un modello su KIE né come si costruisce
una richiesta: chiede `studio_genera_immagine` con una descrizione, e Jarvis
traduce, prenota il budget, lancia il job e restituisce l'id da controllare.

### Gli strumenti esposti

**Lettura** — `stato_business`, `soglie_cpa`, `ads_verdetti`, `trackem_dati`,
`bibbia_leggi`.

**Scrittura** — `bibbia_scrivi` (non-lock, altrimenti deposita proposta),
`task_crea`.

**Studio** — `studio_avatar_crea`, `studio_progetto_crea`,
`studio_storyboard_scrivi`, `studio_genera_immagine`, `studio_genera_video`,
`studio_stato`, `budget_ai`.

Tutto passa dalle stesse regole del resto del sistema: input strutturati,
nessun SQL libero, rilettura dopo scrittura, sezioni lock della Bibbia
intoccabili senza approvazione.

---

## 5. Il percorso di una clip

1. Claude legge dati e Bibbia, propone l'angolo.
2. `studio_progetto_crea` — nasce il progetto, agganciato a un avatar esistente.
3. `studio_storyboard_scrivi` — le scene, con speech e regia.
4. Per ogni scena, `studio_genera_immagine` con i **riferimenti dell'avatar**
   allegati: è il passaggio che tiene insieme il personaggio.
5. `studio_genera_video` — image-to-video partendo dal frame appena generato.
6. `studio_stato` — Claude controlla, e **rigenera solo le scene venute male**.
   Nel tutorial ne sbagliava due su sette: è la norma, non un fallimento.
7. Le clip finite stanno in `studio_assets`, scaricabili.

Il montaggio finale (musica, transizioni, zoom) resta fuori per ora — come nel
tutorial, dove chiude in Premiere. Aggiungere un renderer è un pezzo a sé.

---

## 6. Cosa resta fuori, dichiarato

- **CopyLab** (caricare un'ad vincente ed estrarne trascrizione e key frame)
  richiede un servizio di estrazione frame e trascrizione: è la fase 2.
- **Clonazione voce** richiede una chiave ElevenLabs propria.
- **Montaggio automatico** richiede un renderer video e uno storage: fase 3.
- **Pubblicazione su Meta** resta manuale o dietro approvazione: spende soldi
  veri fuori dal sistema.

---

## 7. Regole ferme

- Nessun job parte senza prenotazione di budget andata a buon fine.
- Un job fallito rilascia la prenotazione e non consuma tetto.
- L'avatar non si descrive nel prompt: si allega come riferimento.
- Ogni asset conserva prompt e modello che l'hanno generato: senza, non si può
  rifare una cosa venuta bene.
- Le chiavi dei provider restano server-side, come tutte le altre.
