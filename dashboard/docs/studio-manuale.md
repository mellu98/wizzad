# Studio — come si fa un video a scene

Il manuale completo della fabbrica: da un'idea (o dall'ad di un altro) a un MP4 montato. Raccoglie in un posto solo regole che altrove stanno sparse fra `CLAUDE.md`, il codice e le prove.

- **Le regole e il perché** stanno qui.
- **I cataloghi** (le 88 sezioni di vendita, i 39 flow, i 29 stili con i loro blocchi di prompt, formati, emozioni, vestiari, set, ricette, lingue, tabella durata→parole) stanno in [`studio-cataloghi.md`](studio-cataloghi.md). Quel file è generato dal codice con `npx tsx scripts/esporta-cataloghi.ts`.
- **Il codice che esegue** sta in `dashboard/lib/studio/`. Accanto a ogni regola qui sotto c'è il file che la contiene.

---

## 0. Dove sta la conoscenza — e cosa si perde cancellando il database

Questo va letto prima di cancellare il progetto Supabase.

| cosa | dove vive | cancellando il database |
|---|---|---|
| la logica: pipeline, prompt, regole, cataloghi (flow, stili, formati, emozioni…) | **codice**, in git (`dashboard/lib/studio/*`, `CLAUDE.md`, questi documenti) | **resta**: è nel repo |
| lo schema (tabelle, view, funzioni, RLS) | `supabase/migrations/*.sql`, in git | **resta**: si ricrea su un progetto nuovo applicando le migration in ordine |
| il catalogo dei motori del brand (`ai_models`: id, `prompt_max`, `duration_values`, `audio_field`, `ruolo`) | database. Il catalogo di piattaforma è seminato dalle migration | i ritocchi fatti a mano dopo le migration **si perdono** |
| gli stili scritti dal brand o da `/admin/skills` (`studio_styles`, versioni, proposte) e il preset «come si gira qui» (`studio_preset`) | database. Il catalogo base è nel codice (`styles.ts`) | il livello scrivibile **si perde**, la base resta |
| la Bibbia di ogni brand (`bibbia_sections`, `bibbia_versions`) | database | **si perde** |
| volti e luoghi (`studio_avatars`: foto di riferimento e vestiario; `studio_luoghi`: riferimenti e inquadrature) | database (le righe) + storage (le immagini) | **si perde** |
| ogni ad (`studio_projects`, `studio_scenes` con battute e regie, `studio_montaggi`) | database | **si perde** |
| la libreria con le schede (titoli, tag, tipologia, chi appare, parlato) | database (`studio_assets`) | **si perde** |
| **i file**: clip, frame, voci, render, upload | **storage Supabase**, bucket `studio` (o S3, se configurato con `ARCHIVIO_S3_*`) | **si perdono anche i file** se stanno su Supabase: cancellare il progetto cancella lo storage |
| studi dei concorrenti (`ref_*`), clipping, procedure (`kb_*`), Hermes (`hermes_skills`, `hermes_knowledge`, `agent_registry`) | database | **si perde** |

### Prima di cancellare il database

Tre copie, in ordine di quanto valgono:

1. **Copia intera del database** (schema e dati, tutto). È la sola che permette di tornare indietro esattamente. La stringa di connessione si trova in Supabase, *Project Settings → Database → Connection string* (URI, porta 5432 diretta o session pooler):

   ```bash
   pg_dump "postgresql://postgres:<PASSWORD>@db.<ref>.supabase.co:5432/postgres" \
     --no-owner --no-privileges -n public -F c -f jarvis-$(date +%F).dump
   # per rileggerlo come testo:  pg_restore -f jarvis.sql jarvis-AAAA-MM-GG.dump
   ```

   Se il piano lo prevede, anche *Database → Backups* scarica il backup giornaliero.

2. **La conoscenza dello Studio in JSON leggibili** (una tabella per file, senza credenziali né dati di ordini e clienti):

   ```bash
   cd dashboard
   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<chiave> \
     npx tsx scripts/esporta-database.ts            # solo tabelle
   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
     npx tsx scripts/esporta-database.ts --file     # anche tutti i file del bucket «studio»
   ```

   Scrive in `dashboard/backup-supabase/<data>/`, ignorata da git. `--file` si può rilanciare: non riscarica quello che c'è già, e i file che non scendono finiscono in `storage/non-scaricati.txt`.

3. **La libreria in cartelle, per uso** (talking head per chi appare, b-roll per luogo, prodotto…): dall'app, `/api/studio/libreria?pacchetto=1` scarica lo script che la ricrea sul computer con `indice.csv` e `LEGGIMI.md`. Va fatto **prima** di cancellare, perché lo script scarica dagli indirizzi dello storage.

Le **chiavi** (`integration_settings`, `mcp_keys`) non vanno in nessun backup del repo. KIE, ElevenLabs, HeyGen, Claude, Meta si ricollegano da `/integrazioni` sul progetto nuovo.

---

## 1. Il modello mentale

Un'ad non è un video: è una **sequenza di scene**, e ogni scena è una battuta più la sua traduzione visiva.

```
idea / copione / ad di un altro
        │
        ▼
  DIREZIONE (vale per l'ad intera: come parla, in che mondo, con che volti e motori)
        │
        ▼
  COPIONE ─ una scena per battuta, ognuna con la sua sezione di vendita
        │
        ▼
  REGIA ─ la traduzione visiva di ogni battuta (testo, costa millesimi)
        │
        ▼
  FRAME ─ l'immagine di partenza di ogni scena (~10 crediti)
        │      ← qui si rivede: è il salto più economico dello Studio
        ▼
  CLIP ─ image-to-video dal frame (~200+ crediti)
        │
        ▼
  VOCE / RIDOPPIO ─ ElevenLabs + lip-sync dove la lingua lo chiede
        │
        ▼
  MONTAGGIO ─ un documento JSON (ordine, tagli, coperture, scritte)
        │
        ▼
  RENDER ─ Remotion su un worker → MP4 → solo allora l'ad è «pronta»
```

Tabelle: `studio_projects` (l'ad), `studio_scenes` (le scene), `studio_assets` (ogni file: frame, clip, voce, render), `studio_jobs` (ogni generazione chiesta a un fornitore), `studio_avatars`, `studio_luoghi`.

Tre principi tengono insieme tutto:

1. **Si spende il più tardi possibile.** Il copy costa millesimi, una clip costa cinquanta centesimi. Ogni decisione si prende dove costa meno sbagliarla: la struttura sulla lavagna, la regia nel testo, l'inquadratura nel frame. La clip arriva solo dopo.
2. **Il modello non ricorda niente.** Ogni generazione è a sé. Quello che deve restare uguale (volto, vestiti, set, stile) va **ri-descritto e ri-allegato ogni volta**.
3. **Una scelta automatica si dichiara.** Il sistema riempie i buchi, non decide al posto tuo. Quello che ha dedotto lo scrive sulla scena e lo dice, così si corregge prima di pagare.

---

## 2. I tre livelli: fondamentali, formato, stile

`lib/studio/formati.ts`, `lib/studio/styles.ts`. Confondere i tre livelli è quello che produce clip incoerenti.

### Fondamentali (valgono ovunque)

- **Ogni generazione è a sé.** «Lo stesso personaggio di prima» non significa niente.
- **I riferimenti vanno etichettati.** Con più immagini allegate, se non si dice quale è cosa, il modello le **fonde** (`etichettaRiferimenti`).
- **Le battute si scrivono** fra virgolette, con l'emozione dichiarata.
- **Formato e durata sono impostazioni**, mai testo del prompt.
- **La metafora fa da controfigura alla promessa.** Il dramma lo porta il visivo (il palloncino che si sgonfia), il copy resta sobrio e verificabile. Un copy che promette sopra un visivo tiepido fa un'ad debole che viene anche bloccata.
- **Il girato resta pulito da testo.** Le scritte sono un livello del montaggio. Eccezioni dichiarate: gli stili con `testoInScena` e le statiche.

### Formato = protocollo di produzione

- `personaggio_parlante`: dialogo nativo, personaggio bloccato.
- `progressione`: voce narrante unica, clip mute.

Sbagliare protocollo non dà un video brutto: dà un video che non si monta.

### Stile = un blocco bloccato in testa al prompt

Ogni stile ha:
- il blocco immagine e quello video, **verbatim**;
- la frase anti-deriva (`fisicita`);
- la posizione della camera;
- il vocabolario di movimento, con la resa di ogni mossa;
- la tabella sintomo → rimedio.

**Il blocco di stile apre il prompt.** Messo in coda, il modello lo tratta come una nota a margine e produce la sua estetica di default.

Gli stili si **ruotano**: il selettore conta gli stili degli ultimi otto progetti e avvisa dalla terza ripetizione. Ogni template decade. Il contrasto nel feed è quello che ferma il pollice.

Livello scrivibile: `studio_styles` (stesso slug sostituisce, slug nuovo aggiunge, la riga del brand vince su quella di piattaforma). Ogni generazione passa da `stileEffettivo(id, brand)`, mai da `stileById`. «Fai migliorare» **propone**, non applica (`studio_style_proposte`).

---

## 3. Gli ingressi: da cosa si parte

Tutti gli ingressi chiamano le **stesse rotte** (`/api/studio/progetto`, `/flow`, `/importa`, `/auto`). Una strada parallela con regole sue sarebbe un secondo posto dove i bug si nascondono.

- **«Cosa vuoi fare»** (`/studio/crea`, `casistiche.ts`): tredici esiti in quattro gruppi. Ogni card dice cosa porti, cosa esce, i passi (al massimo quattro), il tempo e **se si può partire adesso** (`prontezza()`). Se manca qualcosa, il bottone porta a sistemarlo.
- **Ricette** (`/studio/nuovo`, `ricette.ts`): dodici ricette in cinque famiglie. Ogni ricetta dichiara:
  - cosa le serve;
  - cosa decide per te, riga per riga;
  - quante clip escono e quanto costano.

  `cosaManca()` separa i **blocchi** (volto senza foto, copy assente dove è obbligatorio) dagli **avvisi** (motore scollegato: l'ad nasce lo stesso).
- **«Metti solo il copy»** (`/studio/nuovo/auto`): sceglie formato, volto, stile e inquadratura **fra ciò che esiste**, e dichiara ogni scelta col suo motivo. Il copy non si tocca.
- **Framework** (`/studio/framework`): «Scrivi l'ad con questo» crea il progetto, applica il flow e scrive il copy.
- **Percorsi guidati**: podcast, autority, voce fuori campo, formato lungo. Bloccano il **materiale prima del copione** (vedi §11).
- **Da un'ad altrui**: Riadatta, trapianto di struttura, rifacimento col proprio girato (§12).

### La prova pilota

Il momento più caro di un percorso guidato è scoprire **dopo** che il sistema aveva capito un'altra ad. Perciò un'ad appena creata genera **la prima scena madre e basta** e la mostra (`pilota.ts`). Le scelte sono tre:
- procedi;
- rifai questa;
- correggi la regia (costa zero).

Procedendo si accodano solo i **frame**.

### La bozza

Un percorso a metà è un progetto in `draft` (`studio_projects.bozza`). Si salva a mano, si riprende **dal passo** a cui eri, e creando l'ad si finalizza lo stesso progetto.

---

## 4. Il copione

### I flow di vendita (`flows.ts`)

Un'ad è un **flow**: l'ordine in cui le informazioni devono arrivare perché qualcuno compri. Ci sono due livelli:

- **sezioni**: mattoni con `obiettivo` (cosa deve ottenere), `regola` (come si scrive), `concetto` (cosa fa capire), `clip` (che ripresa conviene), `durata`. Alcune hanno `scene > 1` e un `arco`, cioè il compito di ogni battuta: le sezioni che portano l'argomento non si spiegano in una frase;
- **flow**: solo la sequenza degli id di sezione.

L'AI che scrive riceve il **compito preciso di quella posizione nella vendita**, non «scrivi la scena 4».

### Il metodo del copy (`/api/studio/flow`, azione `scrivi`)

- **Argomento prima delle parole.** Ogni sezione porta chi guarda un passo più vicino alla credenza che serve prima dell'offerta.
- **La lingua del cliente**, come riportata nella Bibbia, non quella dell'azienda.
- **Il meccanismo è unico e non si inventa.**
- **L'angolo** lo scrivi tu, oppure viene da `04-strategia/angle` nella Bibbia. Mai inventato.
- Chi è il cliente lo dicono il **tenant** (`accounts.name`) e la sua Bibbia, mai il codice.

La **lavagna** è dove si gioca: si aggiungono sezioni, l'AI le sviluppa, si confrontano le varianti, si butta quello che non serve.

### Le coordinate di Schwartz (`consapevolezza.ts`)

- **Consapevolezza** del lettore: decide il **lavoro** dell'ad. Cinque livelli, ognuno con un lavoro solo.
- **Sofisticazione** del mercato: decide *quanto* differenziarsi. Si legge dalle ads che girano (`stadioDaMercato`), non si sceglie.

Un'ad al livello sbagliato non fallisce con un errore: gira, spende e non converte.

### Quante parole regge una clip (`prompting.ts`)

La tabella base: 5s → 13 parole, 8s → 22, 10s → 35, 15s → 70. Viene corretta per lingua (`densita`) e ritmo; i valori per lingua sono in `studio-cataloghi.md`.

Sforare non allunga la clip: il modello **accelera il parlato o taglia la frase**. Il contatore sta sotto ogni battuta.

### Il copione importato (`importa-copione.ts`, `copy-interprete.ts`, `copione-dialogo.ts`)

Un copione vero è pieno di indicazioni senza forma: «(mostra il bite in mano)», «tono stanco», «B-ROLL: la confezione».
- Buttarle significa pagare una clip in cui il prodotto non c'è.
- Lasciarle nella battuta è peggio, perché il modello le **recita**.

L'AI separa ciò che si sente da ciò che si vede, e traduce il visto nelle impostazioni della scena (mani, emozione, b-roll, luogo, chi parla). **Il parlato resta verbatim.** Senza Claude si importa lo stesso, col parser di forma.

**Chi parla** in un copione a due voci si legge («Marco:», «HOST:», «D:»). Quando il modello interviene, la sua uscita rientra dalla stessa porta, `interpretaCopione`.

**Sostituire il copione non passa mai da un'ad vuota** (`sostituisci-scene.ts`). Le scene nuove nascono prima, le vecchie si tolgono solo se le nuove esistono.

---

## 5. La Direzione — il passo zero

`completa-direzione.ts` (puro). Le impostazioni dell'ad **intera**: come parla, in che mondo, con che volti, con che motori. Apre con la **diagnosi**: quante scene senza volto, luogo, mani o voce, con un bottone che le riempie.

Le regole del completamento, in ordine di quanto costa sbagliarle:
1. **Il volto** lo dice il beat (Domanda → conduce, Risposta → ospite). Dove il beat non lo dice, si alternano i turni **ancorati all'ultimo volto visto**.
2. **Luogo e ambiente** scendono dal progetto.
3. **Le mani** prendono `libere` di default. Senza, il modello ci mette un oggetto a caso, quasi sempre un prodotto che non è il nostro.
4. **La voce** segue il volto; **il frame** segue la camera di chi parla.

**Un campo già valorizzato non si tocca mai.** Quello che non si può decidere resta dichiarato. Il completamento scatta da solo dopo un import e dopo che l'AI ha scritto il copy.

### Il preset del brand (`preset.ts`, `studio_preset`)

«Come si gira qui»: stile, formato, lingua, protagonista, voci, set, vestiti, motori, struttura, stile degli inserti, regole fisse. Misurato su 31 ads: il formato era sempre lo stesso e il set mancava in 29. Il preset **riempie e non impone**: quello che dichiara la singola ad vince, e quello che è stato ereditato si dichiara.

### La chat della Direzione (`direzione-chat.ts`)

Si parla all'ad e l'ad cambia: «Anna su tutte le parlate, il volto via dagli inserti». Quattro confini:
- il perimetro è **un progetto**, e si risolve per nome, mai per id inventato;
- **la chat non spende**;
- ogni scrittura si **rilegge**;
- la battuta si riscrive solo su richiesta esplicita.

---

## 6. Volti, luoghi, vestiti

### L'avatar non è una descrizione: è un record con foto bloccate

- **Foto di riferimento** (`reference_urls`, massimo 6): sono il volto ed entrano in **ogni** generazione. Ci finiscono solo i ritratti (job con `ancora: true`).
- **Libreria dell'avatar** (`studio_assets` con `avatar_id`): tutte le scene fatte con lui. Non tocca l'identità.
- Un avatar nasce **sempre con almeno un riferimento**, altrimenti cambierebbe volto a ogni clip.

### Il vestiario è un campo (`studio_avatars.vestiario`, `vestiari.ts`)

Entra in ogni prompt che descrive il personaggio. Il volto lo tengono le foto, i vestiti no: in un'ad a più clip, un maglione che cambia colore si scopre in montaggio.

### L'identità ha tre fonti (`descriviPersonaggio`)

| fonte | quando | chiusura del prompt |
|---|---|---|
| `foto` | sono allegate le foto dell'avatar | «come nelle immagini di riferimento» |
| `frame` | image-to-video: l'unica immagine allegata è il fotogramma | «come nel fotogramma» |
| `testo` | nessuna immagine (animazione) | la scheda è l'identità |

Dire «come nelle immagini di riferimento» quando non c'è nessuna immagine allegata insegna al modello a immaginarsele. Un personaggio animato senza foto vive di `schedaPersonaggio()`, che si ferma a **tre tratti**: una scheda lunga viene compressa diversamente a ogni generazione. Il blocco si ricopia parola per parola, perché due parafrasi dello stesso personaggio sono due personaggi.

### I luoghi (`studio_luoghi`, `luoghi-preset.ts`)

Il «dove» è un'identità come il «chi»: riferimenti bloccati (la stanza vuota) e **inquadrature** (camera di chi risponde, di chi conduce, totale, dettaglio). Ogni inquadratura è un'immagine **vuota di persone**, pagata una volta e riusata in ogni ad girata lì. Una foto vera della stanza vale più di qualunque descrizione.

### La regola dei 180 gradi (`podcast-prompt.ts`)

Due camere di un'intervista stanno ai due lati di un asse. Senza dirlo, il modello le disegna dallo stesso lato e i due sembrano parlare al muro. `LATI` è deterministico:
- l'**ospite** guarda a sinistra, sul terzo di destra;
- il **conduttore** guarda a destra, sul terzo di sinistra, nella stessa stanza **specchiata**.

---

## 7. La regia e il frame

### La regia (`regia-ai.ts`)

La traduzione visiva della battuta, in inglese perché la esegue un modello. La battuta è del CEO e non si tocca. La regia riceve:
- il contesto dell'ad intera, comprese le regie delle scene riusate, perché uno stacco fra due mondi visivi si vede;
- il concetto della sezione;
- le tre leve di movimento.

**«Da dirigere» è un'azione:** il prossimo passo scrive le regie mancanti, solo dove mancano.

**✦ Idea creativa**: si scrive cosa si vuole vedere in più, e l'AI la **integra** nella regia che c'è già (ambiente, luce e palette restano). Vale su una scena sola. Se contraddice la battuta, vince la battuta. Una scena composta (split-screen) non perde il layout.

### Le mani si deducono (`mani.ts`)

Si leggono dalla battuta («ti mostro», «in mano») e dalla regia («holding the bottle»). La scelta dedotta si **scrive sulla scena** e il motivo arriva nell'avviso. Un infobusiness non ha prodotto: sempre `libere`.

### Il frame (`promptImmagine`)

È l'immagine di partenza di ogni clip, ed è il passo che tiene la coerenza. **Una clip senza frame iniziale è rifiutata.** I riferimenti (foto dell'avatar, luogo, prodotto) si allegano etichettati.

**Rigenerare il frame di una scena che ha già la clip chiede conferma:** un frame nuovo rende sbagliata la clip vecchia.

---

## 8. La clip

### L'ordine del prompt video (`promptVideoDettaglio`)

```
[blocco di stile — apre]
cosa si vede (regia)
→ come è ripreso (camera, selfie)
→ chi è in campo (scheda personaggio + vestiario) e cosa sono i riferimenti
→ cosa fanno le mani
→ le tre leve di movimento (camera / soggetto / ambiente: almeno due insieme)
→ cosa dice, parola per parola, NELLA SUA LINGUA, ripetuto due volte (istruzione + script)
→ emozione e voce
→ anti-deriva (NON_DERIVARE) — chiude
[BOCCA_CHIUSA in coda, solo sulle mute]
```

La battuta va ripetuta due volte perché è così che il lip-sync si aggancia alle parole esatte.

### Il tetto del prompt (`comprimi()`, `ai_models.prompt_max`)

È quello del modello **che verrà usato**: 2500 per Kling, 1500 per Wan. Oltre il tetto il fornitore rifiuta, o taglia in coda proprio dove stanno anti-deriva e bocca chiusa.

`comprimi()` non tronca: sacrifica in un ordine dichiarato.
1. Le versioni corte dei blocchi generici.
2. Poi via i blocchi generici.
3. Solo alla fine si accorcia la regia, al confine di una frase.

**Battuta e blocco di stile non si toccano mai** (peso `sacro`).

### Una clip muta è un protocollo, non una clip senza battuta

Cinque regole, nate da un'ad intera a voce fuori campo guardata clip per clip:
1. **Le mani appartengono a una persona.** La riga delle mani entra solo dove c'è un personaggio dichiarato o un selfie. Su una macro di prodotto inventa una mano gigante.
2. **Niente «as they talk to the camera» in una clip muta** (`MANI_MUTA`, `TRE_LIVELLI_MUTO`).
3. **La bocca chiusa si dice al positivo, in coda, e non si comprime** (`BOCCA_CHIUSA`). Labbra premute «come se tenesse qualcosa in bocca», con l'espressione affidata a occhi, sopracciglia e testa. Una negazione da sola non basta.
4. **La battuta entra come senso solo dove non c'è una bocca.** Sui piani senza volto la narrazione è contesto: una pila di monete deve sapere che è «il preventivo del dentista». Su un primo piano la si darebbe da recitare.
5. **Chi parla non si taglia, chi tace non si allunga** (`durataAmmessa`). Sui motori a durate fisse, una clip che parla prende la durata ammessa subito sopra; una muta prende la più vicina, e a parità si scende.

### Gli inserti b-roll (`broll.ts`, `broll-regole.ts`, `stili-broll.ts`)

Un inserto è una scena **figlia** (`parent_scene_id`) appesa alla sua battuta. Non entra nel conto del copione e in montaggio **copre** la madre: si vede lui, si sente lei.

- **Dove**: lo dice la sezione. Hook, CTA, prezzo, garanzia e testimonianze non ne hanno; meccanismo, dimostrazione e prove sì; problema e benefici forse. Mai due di fila. Un inserto serve dove c'è qualcosa da **far vedere**: su una battuta emotiva toglie la faccia, che è quello che vende.
- **Si dirige come una scena**, perché si paga come una scena: frame, regia, riferimenti (la foto vera del prodotto), durata, mani, luogo.
- **Il testo del riquadro B-ROLL è la regia** (`regiaScena()`). Prima finiva in una nota, e «Genera tutto» saltava l'inserto senza dirlo.
- **In un inserto il volto non si eredita.** Vuoto significa *nessuno in campo*, con `NESSUNO_IN_CAMPO` nel prompt. Le mani si deducono anche solo dal prodotto che **si vede**.
- **Gli inserti hanno un mondo visivo proprio** (`stile_broll`): il presentatore in clay e l'anatomia in 3D. Il contrasto dice che quella è una prova.
- Prima di generarli si **pescano dalla libreria** (`riusaPerInserti`, §10).

### I motori (`ai_models`, `modelli-input.ts`)

La catena di scelta è: modello chiesto → modello del progetto → predefinito del catalogo → altrimenti **non parte** e lo dice.

Ogni riga del catalogo dichiara:
- come si chiama il campo dei riferimenti e quanti ne accetta;
- le durate ammesse (`duration_values`);
- l'interruttore dell'audio (`audio_field`);
- il ruolo (`silenzioso`).

Regole misurate:
- **Se il modello non accetta riferimenti e c'è un avatar, la generazione è rifiutata.** Un modello senza riferimenti non tiene il volto.
- **L'audio nativo si paga solo dove si sente** (`audioNativo`): vero solo su strada `nativa` con parlato.
- **Il motore silenzioso** (Wan 2.6 Flash, un quinto di Kling) si sceglie da solo per mute, inserti e voce fuori campo, e lo dice. **Non prende una clip con un volto da tenere uguale:** su Wan il volto deriva dentro la clip.
- Un id inventato non fallisce al build: fallisce al primo job, dopo aver prenotato il budget. Le righe del catalogo non si cancellano, si spengono.

---

## 9. La voce e la lingua

### Da dove viene la voce (`strada-audio.ts`)

- **inglese** → `nativa`;
- **altra lingua + volto umano + ElevenLabs collegato** → `doppiata`. La clip nasce nativa (recitazione e gesti), poi ElevenLabs legge la battuta con la voce del brand e il lip-sync sostituisce voce e labbra. La clip arriva in **`ritocco`**, non in `done`, e il ridoppio si accoda da solo;
- **oggetto parlante** → `nativa` con l'avviso;
- **ElevenLabs scollegato** → `nativa` con l'avviso, mai una voce inventata;
- `parlata`, `voce` e `muta` sono scelte esplicite e vincono sempre.

### La voce recita l'emozione (`lib/voce/espressione.ts`)

- **Eleven v3**: tag audio nel testo (`[tired]`, `[sighs]`) e stabilità a tre valori. Con un'emozione si scende di un gradino.
- **multilingual v2**: niente tag (li leggerebbe ad alta voce), parametri continui.

L'emozione è nella chiave della cache.

### La lingua (`lib/lingue.ts`, `lib/lingua-uscita.ts`)

`accounts.lingua` è la lingua di casa e `studio_projects.lingua` la sovrascrive. Cambiare la lingua dell'account **congela quella vecchia** sui progetti aperti.

Ogni chiamata a Claude dichiara la sua uscita:
- `italiano`;
- `{ pubblico: lingua }`;
- `motore` (inglese).

Sull'uscita `italiano` la risposta si rilegge e, se è uscita in un'altra lingua, si riprova una volta.

### Il testo dentro l'immagine (`testo-immagine.ts`)

Gli accenti escono giusti, le **parole italiane si rompono** («svegli» → «sveggi»). La punteggiatura tipografica si normalizza; gli accenti non si toccano e si dichiarano al modello uno per uno. Il testo di una statica **si rilegge nell'immagine** prima di pubblicarla.

---

## 10. La libreria e il riuso

`libreria.ts` (puro), `cartelle-libreria.ts`, `libreria-riuso.ts`.

Il girato vive in `studio_assets`, che contiene sia le clip generate sia quelle caricate (`source = 'upload'`). Le cartelle **si calcolano** dalla scheda e non si scrivono:
- talking head per chi appare;
- b-roll per luogo;
- prodotto per uso;
- poi riferimenti, scartate, da classificare.

### Chi può stare sotto un beat: filtri, non punteggi

1. **Sotto una voce fuori campo nessuna clip può parlare**, e «non sappiamo se parla» vale come no.
2. **Formato:** un 16:9 dentro un 9:16 sono due fasce nere.
3. **Diritti:** `solo_studio` (il frame di un'ad altrui) non va mai in onda.
4. **Stile**, solo se entrambi lo dichiarano.
5. **Mai la stessa clip due volte nella stessa ad.**

Il riuso **va guadagnato**: sotto `SOGLIA_RIUSO` si genera, perché un beat riempito con un «quasi» non racconta niente.

`somiglianza` ha tre accorgimenti:
- niente parole vuote;
- via la desinenza, non le lettere;
- media fra la copertura del beat e Dice.

**Il titolo italiano è il passo senza cui la libreria non serve.** Contro clip schedate col solo prompt inglese il riuso era 0 su 3; con un titolo italiano, 3 su 3 («Dai un nome alle clip», `scheda-ai.ts`). Le clip caricate si classificano da tre fotogrammi più la trascrizione: se parla lo dice l'audio, non l'immagine. **Un titolo scritto a mano non si sovrascrive mai.**

**Una scena con la clip non paga il frame.** **La durata si misura** nel browser (`meta.durata_fonte = "misurata"`), non si deduce da quella chiesta al motore.

---

## 11. I formati guidati

- **Podcast** (`podcast.ts`), in tre modi: uno in campo (le domande sono voce fuori campo e l'ospite ascolta muto), due in campo, due più b-roll. Le tappe: i protagonisti con voce e look → il set generato **vuoto** → le due camere nel set → il copione → l'ad.
- **Autority** (`autority.ts`): il parlante su **greenscreen** con bordi netti e niente green spill, così la stessa clip si monta in mezzo schermo, in un angolo o sopra l'inserto. La posa è il fotogramma di partenza di ogni sua clip.
- **Voce fuori campo** (`voiceover.ts`): **nessuna clip parla**. La voce è una sola, incisa sul copione intero, con le clip mute sotto. È il formato più economico: niente lip-sync, niente fuori sincrono. Si taglia dove la voce respira, e ogni clip dura quanto il pezzo che copre. Ha due versioni:
  - `broll`: nessuno in campo;
  - `racconto`: il protagonista c'è ma a bocca chiusa.
- **Formato lungo** (`lungo.ts`, `heygen.ts`): **una spina parlata** (HeyGen, una clip sola con voce e labiale) più le **coperture** che le vanno sopra. L'audio è uno solo e continuo. I beat li segni tu con le righe vuote; il tetto per render spezza ai confini di un beat. Le coperture seguono `doveCoprire`: mai sull'apertura e sulla chiusura, mai due di fila. HeyGen non si presta dal pool: gli avatar sono persone che hanno firmato per *quel* brand.
- **Animazione** («monologo del cattivo», «processo alle confessioni»): la spina di sempre (problema → meccanismo → soluzioni fallite → soluzione → prova → offerta) **recitata da personaggi**. Il meccanismo, noioso in UGC, qui è la parte più guardabile.

---

## 12. Partire dall'ad di un altro

**Prima si studia, poi si scrive.** I file degli altri non vanno mai in onda (`solo_studio`), e niente scraping.

- **Riadatta** (`riadatta.ts`): l'originale si smonta in passaggi. Per ognuno si cerca il **ponte**, cioè il corrispettivo nel nostro prodotto che regge per la **stessa ragione**. Esiti: `regge`, `adattato` o `scartato`. Il copione nasce solo dai ponti usati. I controlli bloccano su:
  - numeri dell'originale che non sono nella Bibbia;
  - somiglianza ≥ `SOGLIA_COPIA`;
  - durata fuori formato;
  - `[MANCA: …]`.
- **Trapianto di struttura**: ad di un **altro settore**. Si tiene lo scheletro (apertura, beat, arco, posizione delle prove), il resto si ricostruisce con la Bibbia.
- **Riscrivi competitor**: ad della **tua arena**. Il suo meccanismo, i suoi numeri, studi, testimoni e garanzia **non attraversano mai**.
  - Da un **diretto** si prende il formato, mai l'argomento.
  - Da un **indiretto** si prende proprio l'argomento: è il **varco**.
- **Rifalla con il tuo girato** (`rifacimento.ts`), l'uscita predefinita di `/studio/doppia`:
  1. le inquadrature si trovano nel browser (soglia di taglio 40, affinata al fotogramma);
  2. Claude legge cosa c'è su ogni inquadratura e le scritte di montaggio;
  3. il girato lo propone la libreria;
  4. la traduzione cambia anche **il marchio**;
  5. la voce è **una presa sola** e comanda i tempi (`ancore`, `rimappa`);
  6. le scritte si rifanno con lo stile e la posizione dell'originale.
- **Doppia** (`doppiaggio.ts`): il video esistente in un'altra lingua. Tagli sul silenzio vero, transcreazione dentro il budget di parole con la **tenuta** dichiarata, sottotitoli che seguono la voce nuova riga per riga. `voce_da` dà alla voce doppiata il suo tempo, perché un pezzo che parte a 12s ha una voce che parte da zero.

---

## 13. Le varianti

`variante.ts` (puro). Si incolla il copy nuovo e il sistema dice cosa cambia. L'allineamento è una **programmazione dinamica su somiglianza di token**, non un modello: «questa scena è la stessa?» non ammette una risposta che cambia a ogni chiamata.

Tre bande:
- **`uguale`**: battuta identica parola per parola. Si riusa la clip, **audio compreso**. Costa zero.
- **`ritocco`**: somiglianza ≥ 0,72. Frame e regia restano, la clip si **ridoppia** col lip-sync (0,10 € invece di 0,60 €). La scena nasce in `status = 'ritocco'`, non in pronta.
- **`cambiata`**: si rifà tutto.

Regole:
- una scena vecchia e una nuova adiacenti sono una **sostituzione**, non una cancellazione più un'aggiunta;
- una battuta cambiata perde il materiale;
- la voce unica non si copia.

`confronta` non scrive niente e `crea` **ricalcola** dagli stessi input.

Il filo verso Meta (`meta-legame.ts`): «J66 · …» all'inizio del nome dell'inserzione vuol dire ad 66. È l'unico campo che passa da wizzadd.ai a Meta e torna indietro senza API.

---

## 14. Generare: coda, stato, budget

### La coda (`coda.ts`, `coda-conti.ts`, `studio_coda`)

«Genera tutto» accoda sul **server**: chiudere la scheda non ferma il lavoro. Il motore sono tre momenti che accadono già:
- il **callback del fornitore**, che libera un posto e tira la prossima;
- il polling della pagina;
- la rotta `/api/studio/coda`.

Regole:
- al massimo 6 generazioni in volo per brand e 18 in tutto;
- turno round-robin fra i brand;
- riprova crescente (30 s, 2 min, 8 min) solo per gli errori transitori;
- i crediti finiti sospendono il **brand**, non la singola voce;
- la clip aspetta il suo frame **all'avvio**, non all'accodamento;
- la presa è atomica;
- una generazione alla volta per scena e per tipo, anche dal bottone singolo (`giaInVolo`).

### Lo stato della scena (`stato-scena.ts`)

**Lo stato dice cosa c'è sulla scena, l'errore dice cosa è andato storto l'ultima volta.**
- Un fallimento non toglie materiale, quindi non cambia lo stato di una scena che ha ancora quello che aveva.
- Lo stato di partenza si scrive sul job (`input.stato_prima`).
- Riscrivere la battuta di una scena girata la riapre in `ritocco` e stacca la voce vecchia.

Un fallimento all'avvio lascia una riga `error` in `studio_jobs`. Un errore si legge **sulla scena** che l'ha prodotto.

### Il budget (`budget.ts`, `ai_spend`)

Si **prenota prima di spendere**.
1. La riga nasce `reserved` con la stima.
2. Se il residuo non copre la stima, il job non parte.
3. A fine job passa a `settled` col costo reale.
4. Se il job fallisce, la prenotazione si rilascia.

`actual` vuol dire «confermato dal fornitore», mai la stima ricopiata. Il budget mostrato è quello che la prenotazione controlla (la settimana).

---

## 15. Il montaggio e il render

### Un documento, due lettori (`montaggio.ts`, `studio_projects.montaggio`)

L'anteprima nel browser e il pacchetto Remotion leggono lo **stesso** documento con le stesse regole: un'anteprima con regole sue mentirebbe sul render. Contiene ordine dei segmenti, tagli, card di testo, scritte, sottotitoli, coperture, zoom, musica.

- **Le versioni** stanno in `studio_montaggi`; l'attivo è uno solo.
- **«Cosa non torna»** (`diagnosiMontaggio`) segnala:
  - una scritta che comincia dopo la fine;
  - l'apertura muta;
  - i sottotitoli spenti su clip parlate;
  - una clip ferma oltre 12s.
- **Il montatore AI propone, non applica.** Non riscrive le battute e passa da `normalizzaMontaggio`.
- **Gli inserti coprono la loro battuta**, non vanno in fila.
- **La voce separata sostituisce l'audio della clip** (`nativoMuto`) e parte dal punto di taglio.
- **«Monta da solo»** è una catena: buchi → montatore → sottotitoli → salvataggio → render.

### I buchi di voce (`silenzi.ts`)

Le soglie sono misurate:
- **sotto 0,6 s c'è il ritmo**, non un buco;
- il **respiro** di 0,18 s resta ai lati del taglio;
- nessun pezzo sotto 0,8 s resta isolato;
- sotto 0,25 s risparmiati il taglio non vale lo stacco.

I confini si agganciano alle **parole vere** di Scribe; senza trascrizione non si taglia. Le scritte si rimappano. I pezzi ricomposti si nascondono con uno zoom alternato (`alternaZoom`, massimo 1,6).

### Il render (`remotion.ts`, `render-worker.mjs`)

Il pacchetto è una cartella Remotion con le clip, i sottotitoli (dai tempi veri se ci sono, altrimenti stimati e dichiarati) e `scarica-assets.mjs`, perché gli URL dei provider scadono. Una scena senza clip diventa una card di testo.

Il worker è un workflow di GitHub Actions: parte a orario e con un `repository_dispatch`.

**`ready` lo scrive solo `consegnaRender`**, dopo aver riletto l'MP4: è l'unico evento verificato che vuol dire «finita».

---

## 16. Le altre uscite

- **Statiche in blocco** (`statiche.ts`): riferimenti × lingue × varianti.
  - La struttura si legge **una volta per riferimento**; il copy si riscrive per lingua.
  - Il testo va **dentro** l'immagine (`promptStatica`); motore predefinito GPT Image 2, Nano Banana per tenere un volto.
  - Ogni immagine si tiene o si scarta, e «Rifai le scartate» riprova solo quelle.
- **Native** (`native-lettera.ts`): una foto da rullino e una lettera lunga in prima persona che vende. Si controllano:
  - l'hook nei primi 125 caratteri, senza prodotto;
  - il prodotto dopo un terzo del testo;
  - almeno tre alternative scartate.

  Ogni lettera esce con quattro hook e due narratori.
- **Advertorial** (`advertorial.ts`): dieci beat. Si ferma su tre errori:
  - la colpa addosso al lettore;
  - la guarigione dal primo giorno;
  - il prezzo prima dell'ancoraggio.
- **Clipping** (`lib/clipping/`): da un lungo a verticali. Una trascrizione per sorgente; i confini si agganciano alle parole; durata 15–90 s.

---

## 17. Le prove che tengono onesta la logica

Ogni modulo puro ha la sua prova in `dashboard/scripts/prova-*.ts`. `npm run verifica` le lancia tutte, con typecheck, audit del confine fra tenant e build. Le più legate alle scene:

`prova-direzione` · `prova-mani` · `prova-modelli-input` · `prova-prompt-limite` · `prova-stato-scena` · `prova-strada-audio` · `prova-variante` · `prova-voiceover` · `prova-autority` · `prova-podcast-inquadrature` · `prova-luoghi-preset` · `prova-broll-regole` · `prova-libreria` · `prova-montaggio` · `prova-silenzi` · `prova-pacchetto` · `prova-riadatta` · `prova-rifacimento` · `prova-doppiaggio` · `prova-lungo` · `prova-ricette` · `prova-casistiche` · `prova-sostituisci` · `prova-coda` · `prova-testo-immagine`.
