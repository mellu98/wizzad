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

## 6. Fase 2 — ricreare l'esperienza MaxFusion dentro Studio

Analisi dal tutorial (video + schermate). MaxFusion è fatto di TRE viste per
progetto — **Videos | Images | Storyboard** — più un laboratorio, **CopyLab**.

### 6.1 Le schermate di MaxFusion, una per una

**CopyLab (il laboratorio di reverse-engineering)**
1. trascini l'ad vincente → player al centro, **trascrizione automatica** nel
   pannello destro (tab Transcription / Audio / InstaClone);
2. **Choose frames**: timeline sotto il player, bottone *Mark frame* a ogni
   cambio scena, marker viola sulla barra, *Save frames*;
3. striscia di **miniature numerate con timestamp** sotto il player;
4. menu contestuale per frame: *Send to Banana Clone* · *Add to Images* ·
   *Send to Storyboard* · *Download* · *Delete*;
5. **Banana Clone**: rigenera il frame con l'AI — stessa composizione, stesso
   layout, versione nuova (col tuo prodotto);
6. **InstaClone**: clona la voce dal video caricato (nome, lingua,
   descrizione), oppure *Choose voice actors*: griglia di voci con filtri
   lingua/genere/età, anteprima, *Design New Voice*, *My Voices*.

**Storyboard (la catena di montaggio)**
- una **card per scena**: badge *Scene N*, modello (Veo 3.1), formato (9:16),
  durata (8s), toggle Images/Videos, slot **Start** e **End** frame, colonna
  **Speech**, colonna **Prompt** (regia). Icone duplica/elimina, "+" per
  inserire una scena;
- **composer in basso**: scena attiva, modello, speech, descrizione della
  scena, scelta/upload immagine, *Choose voice*, **Generate col costo in
  crediti scritto sul bottone**;
- *Generate all* in alto a destra;
- scena venuta male → ritocchi il prompt e rigeneri SOLO quella; se fallisce,
  **i crediti tornano indietro**;
- **Videos / Images**: la libreria del progetto, tutto ciò che è stato
  generato o importato.

Fuori dal tool: montaggio finale (musica, transizioni) in Premiere.

### 6.2 Cosa Jarvis ha già (e non va rifatto)

| Pezzo MaxFusion | In Jarvis | Stato |
|---|---|---|
| Crediti col rimborso su errore | budget AI con prenota/consolida/rilascia | fatto, più rigoroso |
| Coerenza del personaggio | registro avatar con riferimenti bloccati | fatto, più forte (loro non ce l'hanno) |
| Scene con start/end frame, speech, prompt, durata, modello | `studio_scenes` | schema fatto, UI da fare |
| Banana Clone | nano-banana con `image_urls` (già nel provider) | manca solo il bottone |
| Libreria | `studio_assets` con prompt e modello | schema fatto, UI da fare |
| Generazioni asincrone per scena | `studio_jobs` + KIE createTask/recordInfo | fatto |

### 6.3 Il piano, in quattro fasi

**Fase A — Storyboard visivo** (`/studio/[id]`) — il cuore.
- Tre tab per progetto: **Video | Immagini | Storyboard**, come MaxFusion.
- Card scena identiche al modello: start/end frame cliccabili (genera /
  scegli dalla libreria / carica), speech, prompt di regia, formato, durata,
  stato del job in tempo reale, **costo stimato scritto sul bottone Genera**.
- *Genera tutto* in alto: lancia le scene in sequenza, una chiamata per
  scena (stessa difesa anti-timeout della pipeline Hermes).
- Rigenera la singola scena; il rilascio della prenotazione sui fallimenti
  c'è già.
- Servono le API interne (finora lo Studio si comanda solo via MCP).

**Fase B — CopyLab** (`/studio/copylab`).
- Upload dell'ad di riferimento su **Supabase Storage** (bucket `studio`).
- Player + timeline con *Segna frame*: l'estrazione dei frame avviene
  **nel browser via canvas** — niente ffmpeg server-side, funziona su Vercel,
  ed è anche più preciso perché scegli tu il fotogramma esatto.
- Striscia miniature con timestamp; per frame: **Ricrea con AI** (nano-banana
  con il frame come riferimento = Banana Clone), **→ Libreria**,
  **→ Storyboard** (diventa lo start frame di una scena nuova), Scarica.
- Trascrizione: **ElevenLabs Scribe** (stessa chiave della voce, abbonamento
  flat); ripiego onesto: campo per incollare il transcript a mano.

**Fase C — Voce (decisa: ElevenLabs, il CEO ha l'abbonamento).**
- Due strade che convivono: **Veo 3 genera l'audio nativamente** (lo speech
  entra nel prompt video come battuta di dialogo — implementato in
  `/api/studio/genera`), e **ElevenLabs sintetizza la traccia** per scena
  (`lib/studio/elevenlabs.ts`), salvata nel bucket `studio` e agganciata alla
  scena. Catalogo voci e cloni dal selettore del progetto.
- Abbonamento flat: **non passa dal budget AI a consumo**; il limite vero sono
  i caratteri del piano, mostrati in Integrazioni.
- La trascrizione di CopyLab userà **Scribe** (`trascrivi()` già pronta).

**Fase D — Rifiniture.**
- Duplica scena, riordino, inserisci scena in mezzo.
- End frame anche generato (già previsto dallo slot `end`).
- Export: lista clip scaricabili in ordine di scena. Il montaggio resta fuori,
  come nel flusso MaxFusion (lui chiude in Premiere).

### 6.4 Cosa resta dichiaratamente fuori

- Montaggio automatico (renderer + musica): fase successiva, pezzo a sé.
- Pubblicazione su Meta: manuale o dietro approvazione — spende soldi veri.

## 6-bis. Le lingue — una politica sola

Le ads di riferimento arrivano spesso dall'America. La regola è: **si carica
l'originale così com'è**, e ogni pezzo del sistema parla la lingua del suo
destinatario.

| Campo | Lingua | Perché |
|---|---|---|
| Transcript del riferimento | originale (di solito EN) | è materiale di studio, Scribe rileva la lingua da solo |
| **Speech** delle scene | **italiano** | è quello che il pubblico sente; Veo lo pronuncia e ElevenLabs lo sintetizza |
| **Regia** delle scene | **inglese** | la leggono i modelli video/immagine, che seguono meglio l'inglese |
| Suffissi di stile (`styles.ts`) | inglese | idem: sono per i modelli |
| UI, nomi, tagline | italiano | sono per il CEO |

Il ponte è **"Adatta per ONYX"** (`/api/studio/adatta`, bottone nel tab
Riferimento): prende il transcript in qualunque lingua e produce lo
storyboard — speech italiano ADATTATO (non tradotto: riferimenti culturali
italiani, euro, contrassegno come leva di fiducia, niente claim medici),
regia in inglese, beat giusti. Usa la chiave Claude di Jarvis, logga in
`ai_usage`, e SOSTITUISCE le scene previa conferma (le clip già generate
restano in libreria). Lo stesso lavoro può farlo Claude Desktop via MCP:
`studio_stato` espone il transcript con la stessa istruzione.

## 6-ter. Frame, libreria e directory dell'avatar

### Scegliere i frame

Il tab Riferimento apre un selettore a schermo pieno (`FramePicker`): il
video scorre, si ferma sul fotogramma esatto (frecce = un fotogramma, shift =
un secondo, `M` = marca) e si marcano **quanti frame si vuole prima di
salvare**. Le catture vivono nel browser finché non si preme Salva: chiudere
senza salvare non lascia niente né in storage né in tabella.

I frame salvati si **riordinano col drag**. L'ordine sta in
`studio_assets.idx` e non è mai quello di cattura: è la scaletta dell'ad che
stiamo per rifare.

### I verbi della libreria

Ogni immagine — un frame del competitor, una scena generata, un ritratto —
può prendere più strade, tutte da `/api/studio/assets`:

| Azione | Da → a | Cosa fa |
|---|---|---|
| `pulisci` `sottotitoli` | immagine → immagine | toglie sottotitoli, watermark, loghi e grafiche, ricostruendo cosa c'era dietro |
| `pulisci` `personaggio` | immagine → immagine | toglie la persona e ricostruisce l'ambiente: resta una **scena vuota**, pronta per il nostro avatar |
| `pulisci` `greenscreen` | immagine → immagine | tiene **solo** la persona e mette il fondo verde piatto: pronta da scontornare in montaggio |
| `rifai` | immagine → immagine | stessa inquadratura, **il nostro avatar**, il nostro stile, il nostro prodotto |
| `anima` | immagine → clip | image-to-video, con **durata**, **contesto** e battuta italiana |

Le tre pulizie ricevono **solo l'immagine di partenza**: nessun riferimento
avatar, altrimenti cambierebbe la persona. Sono modifiche chirurgiche, non
restyling.

L'avatar e lo stile si scelgono in una barra sola sopra la striscia dei
frame: si applicano a tutte le azioni rapide, invece di ripetere un pannello
per ogni miniatura.

### Il frame come banco di lavoro

Cliccando un frame si apre il suo banco: a sinistra la versione che stai
guardando, a destra **tutte le versioni** nate da lui e gli strumenti.

Le generazioni partono sempre dalla **versione mostrata**: se hai già tolto i
sottotitoli, l'animazione parte da quella pulita e non dall'originale sporco.

La parentela è volutamente **piatta**: pulisci un frame, animi la versione
pulita, e la clip resta figlia del *frame*, non della versione. Serve a
questo — aprire un frame e vedere in una lista sola tutto ciò che ne è
uscito, invece di scavare in un albero.

`chosen_id` dice quale versione vale: è quella che la card mostra in
copertina. Si cambia in qualsiasi momento, e «torna all'originale» rimette
tutto com'era. Nessuna versione viene distrutta scegliendone un'altra — è
il motivo per cui teniamo la parentela invece di sovrascrivere.

### La tab Finale — il tavolo di consegna

Quando le clip sono pronte il lavoro non finisce dentro Jarvis: finisce in
CapCut. La tab **Finale** raccoglie il materiale in **ordine di montaggio**,
ogni pezzo col **suo copy accanto**:

- i file si scaricano davvero (fetch → blob → salvataggio col nome giusto,
  `nome-01-hook.mp4`), non si limitano ad aprire una scheda; se il provider
  blocca il download cross-origin il file viene aperto e **lo si dichiara**;
- `↓ Scaletta .txt` produce l'elenco da tenere aperto di fianco al montaggio:
  beat, durata, copy e URL di ogni scena;
- `⧉ Copia tutto il copy` mette lo script in clipboard, pronto per i
  sottotitoli;
- la sezione **Materiale extra** raccoglie ciò che non è agganciato a una
  scena — pulizie, ricreazioni, clip nate da un frame — che altrimenti
  resterebbe sepolto in libreria.

Gli URL dei provider scadono: la tab lo dice, perché scaricare presto non è
un vezzo.

### La directory dell'avatar

Un avatar ha **due insiemi distinti**, e confonderli rovina la coerenza:

- le **foto di riferimento** (`studio_avatars.reference_urls`, max 6): sono
  il volto, entrano in ogni generazione. Ci finiscono solo i ritratti —
  i job che partono con `ancora: true`;
- la **libreria** (`studio_assets` con `avatar_id`): tutte le scene e le clip
  fatte con lui. Cresce senza limite e non tocca l'identità.

Dalla home dello Studio, per ogni avatar, si scrive un prompt, si sceglie
uno stile fra i dieci preset e si genera **una scena nuova della stessa
persona**. La scena entra in libreria, e da lì si anima.

### Cestini

Tutto ciò che si crea si può buttare: frame, immagini, clip, scene, avatar,
progetti. Eliminare un asset sgancia prima le scene che lo usavano (un
riferimento morto farebbe fallire la clip con un errore incomprensibile) e
rimuove il file dallo storage **solo se è nostro** — gli URL dei provider
scadono da soli e non ci appartengono. Eliminare un progetto porta via scene,
asset e job; le righe di `ai_spend` restano, perché quella spesa è stata
fatta davvero.

## 6-quater. I motori e i collegamenti

### Il catalogo (`ai_models`)

Quale modello, di quale app. Sta in tabella e non nel codice per un motivo
concreto: gli ID cambiano nei market dei provider, e ogni modello vuole
l'input a modo suo.

| Campo | A cosa serve |
|---|---|
| `model_id` | il valore esatto che il provider si aspetta |
| `ref_field` | come si chiama il campo dei riferimenti: `image_input`, `image_urls`, o `null` se non li accetta |
| `ref_max` | quanti riferimenti accetta (oltre, si tagliano e lo si dichiara) |
| `duration_field` / `duration_as_text` | Kling vuole `"8"`, Veo vuole `8` |
| `extra` | campi fissi da aggiungere a ogni richiesta (`resolution`, `mode`, `sound`…) |
| `stima` | l'euro che viene **prenotato** sul tetto prima di partire |

Seed verificato sulla documentazione dei provider: `nano-banana-2`
(14 riferimenti, `image_input`), `nano-banana-pro` (8), `google/nano-banana`
(**nessun riferimento**), `google/veo3-fast`, `kling-3.0/video` (durata come
stringa), `sora-2-image-to-video`, `higgsfield-ai/soul/standard`.

### La regola che evita il danno silenzioso

`google/nano-banana` **non accetta immagini di riferimento**. Usarlo come
motore immagini significa generare senza le foto dell'avatar: un volto diverso
a ogni scena, senza nessun errore che lo dica, e te ne accorgi dopo aver
pagato sette clip.

Per questo `generaImmagine` **rifiuta** la generazione quando ci sono
riferimenti e il modello non li supporta, invece di partire lo stesso. Stessa
cosa per il video senza frame iniziale.

### Come si sceglie

1. il modello chiesto esplicitamente — dalla pagina del progetto, o da Claude
   via MCP (`modello: "kling-3.0/video"`);
2. il modello del progetto (`studio_projects.image_model_id` / `video_model_id`);
3. il predefinito del catalogo (`is_default`, uno solo per tipo — è un indice
   unico, non una convenzione);
4. se non c'è nulla di abilitato, la generazione non parte e lo dice.

### I collegamenti MCP (`/integrazioni/mcp`)

| Server | Come | Budget |
|---|---|---|
| **Jarvis** | `mcp-remote` su `/api/mcp` + token | prenotato prima di spendere |
| **Higgsfield** | MCP ospitato: `https://mcp.higgsfield.ai/mcp`, login con l'account, nessuna chiave | fuori dal tetto |
| **ElevenLabs** | ufficiale: `uvx elevenlabs-mcp` + `ELEVENLABS_API_KEY` | abbonamento flat |
| **KIE** | nessun MCP ufficiale; comunità (`@felores/kie-ai-mcp-server`) | fuori dal tetto |

Higgsfield è raggiungibile anche *dentro* Jarvis via REST
(`POST /{model_id}`, `GET /requests/{id}/status`, header
`Authorization: Key <key>:<secret>`): in quel caso la spesa passa dal budget
come tutto il resto.

## 7. Regole ferme

- Nessun job parte senza prenotazione di budget andata a buon fine.
- Un job fallito rilascia la prenotazione e non consuma tetto.
- L'avatar non si descrive nel prompt: si allega come riferimento.
- Ogni asset conserva prompt e modello che l'hanno generato: senza, non si può
  rifare una cosa venuta bene.
- Le chiavi dei provider restano server-side, come tutte le altre.
