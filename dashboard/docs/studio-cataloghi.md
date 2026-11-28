# Studio — i cataloghi

Generato da `scripts/esporta-cataloghi.ts` leggendo i moduli del codice. **Non si modifica a mano**: si cambia il catalogo nel codice e si rilancia lo script.

Il manuale che spiega come questi pezzi lavorano insieme sta in `studio-manuale.md`.

## Quante parole regge una clip

Sforare non allunga la clip: il modello accelera il parlato o taglia la frase. Valori per l'italiano e l'inglese, già corretti per la densità della lingua e per il ritmo misurato.

| secondi | it min–max | en min–max |
|---|---|---|
| 3 | 5–7 | 7–9 |
| 5 | 9–11 | 11–14 |
| 6 | 11–14 | 14–18 |
| 8 | 15–19 | 19–24 |
| 10 | 24–31 | 30–39 |
| 12 | 33–42 | 41–53 |
| 15 | 48–62 | 60–77 |

## I fondamentali (valgono ovunque)

> Motion: at least two of these three at once — the camera moves (push-in, orbit, tilt or handheld drift), the subject acts (enters, leans, gestures, performs the action of the line), the environment reacts (light shifts, particles, objects respond). A static subject in a static frame is dead air.

- **Ogni generazione è a sé** — Tutto ciò che deve restare uguale fra una scena e l'altra va ri-descritto e ri-allegato in ogni singola generazione. *Perché:* Il modello non ha memoria fra due chiamate. «Lo stesso personaggio di prima» non significa niente: la coerenza non è ricordata, è ricostruita ogni volta.
- **I riferimenti vanno etichettati** — Quando alleghi più di un'immagine, dichiara nel prompt cosa è ciascuna: «image 1 = il personaggio, image 2 = il frame di partenza». *Perché:* Senza etichette il modello fonde i riferimenti e ottieni un ibrido: il volto giusto nell'ambiente sbagliato, o il prodotto con la faccia della persona.
- **Le battute si scrivono, non si descrivono** — La frase esatta fra virgolette, con l'emozione della voce dichiarata. Mai «parla del prodotto». *Perché:* Il lip-sync si aggancia alle parole scritte. Una descrizione produce un labiale che non corrisponde a niente.
- **Formato e durata sono impostazioni, non prompt** — Rapporto d'aspetto, risoluzione e durata vanno nei campi della richiesta, mai nel testo del prompt. *Perché:* Scritti nel prompt il modello prova a disegnarli — compaiono bordi neri, scritte «9:16», cornici.
- **La metafora è la controfigura della promessa** — Il dramma lo porta il visivo, non le parole: un palloncino che si sgonfia, un parabrezza appannato che si pulisce, una parete che cede. Il copy resta sobrio e verificabile, e su tutto ciò che si ingerisce va il disclaimer. *Perché:* Un visivo estremo con un copy sobrio è un'ad forte che resta in aria. Un copy che promette su un visivo tiepido è un'ad debole che viene anche bloccata — ed è la tentazione naturale di questo formato, perché scrivere una promessa costa niente e girare la metafora costa una clip.
- **Il girato resta pulito da testo** — Nessun sottotitolo, nessuna scritta dentro le immagini e le clip generate. Il testo è un livello del montaggio. *Perché:* Il testo generato è storto, spesso con errori di ortografia, e non si può correggere senza rigenerare tutta la clip.

Chiusura fissa di ogni prompt video (anti-deriva):

```
No character drift, no morphing faces, consistent set and clothing throughout the shot.
```

Su un inserto senza nessuno in campo:

```
Nobody in frame: no person, no face, no body — at most a pair of hands, and only if the action needs them. The object is the subject.
```

## I formati (protocolli di produzione)

### 🗣 Personaggio parlante (`personaggio_parlante`)

È animato (non fotorealistico) e qualcuno parla in camera. Solo questi due vincoli sono duri: chi sia il personaggio, quanti siano e in che stile siano resi sono variabili creative.

**Quando:** Quando il messaggio va spiegato da qualcuno, e un attore vero costerebbe o non sarebbe credibile. Per ONYX: il bite che si presenta da solo, o la mandibola che racconta cosa le succede di notte.

**Audio:** nativo · **personaggio bloccato:** sì

**La catena, in ordine:**

1. Disegna il personaggio: una tavola pulita, personaggio solo, posa neutra, fondo semplice. È la fonte di verità di tutto il video.
2. Scrivi lo script e scegli l'hook visivo: il primo fotogramma, prima che si dica una parola, deve fermare lo scroll a volume zero.
3. Un frame di partenza per beat: si allega la tavola del personaggio e lo si rimette nell'ambiente e nell'azione di quel beat.
4. Raggruppa i beat consecutivi in poche generazioni video, etichettando quale immagine apre quale beat.
5. Monta.

**Regole:**

- **Ogni personaggio deve avere una faccia che emoziona** — Persona, animale o creatura ce l'hanno già. Un oggetto, un prodotto, un ingrediente o un organo va antropomorfizzato: occhi, bocca, un modo di gesticolare, e va deciso DOVE sta la faccia (occhi sull'etichetta, bocca sotto). *Perché:* Il vincolo duro del formato è che qualcuno parli. Un soggetto che non può guardare in camera e cambiare espressione non è ancora un personaggio.
- **Una tavola sola, ri-allegata ogni volta** — Genera la tavola del personaggio una volta; ogni beat parte da lì, ri-allegandola e ri-descrivendo il personaggio. Mai derivare un beat dal beat precedente. *Perché:* Derivando a catena il personaggio deriva: a metà video ha un altro naso e non te ne accorgi finché non monti.
- **Ogni beat si muove su almeno due livelli** — Dei tre — camera che si muove, personaggio che agisce, ambiente che reagisce — ne servono almeno due contemporaneamente. Tre è meglio. *Perché:* Un personaggio fermo che parla è tempo morto, per quanto buono sia lo script. È il movimento che porta la battuta.
- **Il visivo è la prova della battuta** — L'ambiente e l'azione di ogni beat sono la traduzione letterale della frase detta in quel momento. Leggi la battuta e chiediti: se lo potessi vedere, cosa vedrei? *Perché:* Il test è guardare senza audio e capire lo stesso. Un effetto decorativo che non c'entra con la frase è tempo sprecato e budget speso.
- **Il personaggio porta la marca, l'ambiente può viaggiare** — Palette, luce e umore del personaggio sono segnale di marca e si bloccano nella tavola. L'ambiente invece cambia liberamente a ogni beat. *Perché:* L'errore più comune è dare a ogni marca lo stesso fondo scuro con luce blu: è buttare via il segnale di marca per un default.

**Struttura dello script:** «Io sono X. Faccio Y. Quindi a te succede Z.» Ogni personaggio si presenta, dice il suo meccanismo, dice la conseguenza fisica. È modulare, visivo (ogni «io sono X» è una rivelazione) e credibile (meccanismo + conseguenza).

- *Presentazione pura* — Marca premium, brand awareness, più ingredienti che si presentano a turno. Nessun problema agitato.
- *Problema poi soluzione* — Pubblico freddo. Si apre agitando un problema vero, poi arrivano i personaggi-soluzione.
- *Cattivo poi eroe* — Massimo intrattenimento. Il problema è un personaggio che parla per primo in negativo, poi l'eroe ribalta.

Apertura del prompt:

```
Animated character spot. The character talks directly to camera.
```

### 🦴 Progressione (scheletro) (`progressione`)

Una voce narrante unica racconta una progressione che sale — «cosa succede se ___? Giorno 1… Giorno 30… Giorno 365» — e sotto scorrono clip mute con un personaggio ricorrente bloccato.

**Quando:** Quando il beneficio si accumula nel tempo, o quando il costo di non fare niente peggiora. Per ONYX: cosa succede al tuo sonno dopo una notte, dopo un mese, dopo un anno.

**Audio:** voce_unica · **personaggio bloccato:** sì

**La catena, in ordine:**

1. Scrivi lo script: domanda che apre un buco di curiosità, 5–7 beat che salgono, pagamento finale.
2. Tavola visiva: scegli il personaggio ricorrente e il mondo, e mappa ogni riga della voce su un beat.
3. Blocca il personaggio con una tavola, poi un frame di partenza per beat.
4. Genera la voce narrante come UNA presa unica, poi trascrivila parola per parola: è l'orologio di tutto il video.
5. Genera le clip MUTE, cronometrate sulla voce, e montale sopra.

**Regole:**

- **La voce si genera per prima, in una presa sola** — Tutto lo script in un unico file audio, poi trascritto con i tempi parola per parola. Le clip si generano dopo, mute, e si tagliano su quei tempi. *Perché:* Generando la voce a pezzi il ritmo deriva e le clip non combaciano più. Con una presa sola i tempi sono un fatto, non una stima — ed è anche l'unico modo di avere sottotitoli precisi al fotogramma.
- **Una riga di voce = un beat = un gradino** — Mai due idee nello stesso beat. *Perché:* Due idee in un beat rompono il ritmo della scala, ed è la scala che tiene incollati.
- **La spina dorsale è una scala che sale** — Tempo (giorno 1 → 30 → 365), quantità (1 → 5 → 42) o livello (fase 1 → 5). Scegli quale e tienila. *Perché:* Senza una scala esplicita il video è una lista, e una lista non crea attesa.
- **Diagnostica il prodotto prima di scegliere l'arco** — Si accumula con l'uso → trasformazione. Sostituisce uno stato che peggiora → costo del non fare. Rompe un vecchio metodo → limite. Vivido in un mondo inatteso → scenario. *Perché:* «Trasformazione» è un'opzione, non il default. Metterla sempre spreca i prodotti il cui punto forte è il disastro evitato.
- **Le clip si generano mute** — Nessun dialogo dentro le clip: la voce è un livello separato del montaggio. *Perché:* Una clip con audio nativo sotto una voce narrante dà due voci sovrapposte, e non si toglie senza rigenerare.

**Struttura dello script:** Domanda che apre un buco («cosa succederebbe se…?»), poi 5–7 beat che salgono di intensità, uno per gradino, poi il pagamento: trionfo (trasformato, incoronato) o catastrofe (sistema che cede).

- *Trasformazione / tempo* — «Usalo per 30 giorni». Il beneficio si accumula.
- *Costo del non fare / tempo* — «E se non lo sistemi mai». Lo stato attuale peggiora da solo.
- *Limite / quantità* — «Fin dove regge il vecchio metodo prima di rompersi».
- *Scenario / origine* — «E se l'avessi avuto in [mondo]». Rende vivido per contrasto.

Apertura del prompt:

```
Cinematic 3D animated render. Silent footage: no dialogue, no captions.
```

## Le mani

- **automatico · mani libere** (`non_specificato`) — Non dichiarato: si assume che non tenga niente in mano, e il prompt lo dice al modello. Se il prodotto va mostrato, scegli «prodotto in mano».
- **🧴 prodotto in mano** (`prodotto`) — Tiene il prodotto della foto e lo mostra mentre parla.
- **🖐 mani libere** (`libere`) — Gesticola naturalmente, e nessun oggetto compare in mano.

## Le emozioni della scena

Lo stesso catalogo guida il prompt video e la voce (tag audio di Eleven v3).

| id | etichetta | gruppo | frammento nel prompt |
|---|---|---|---|
| esausto | 😩 Esausto | negativa | utterly exhausted: heavy drooping eyelids, dark circles under the eyes, slack facial muscles, slumped shoulders, slow drained movements, barely holding themselves up |
| stanco | 🥱 Stanco | negativa | visibly tired: soft unfocused gaze, occasional slow blink, shoulders slightly dropped, sluggish posture, suppressing a yawn |
| frustrato | 😤 Frustrato | negativa | frustrated: tight jaw, furrowed brow, sharp exhale through the nose, tense hands, small abrupt movements of irritation |
| stressato | 😰 Stressato | negativa | stressed and overwhelmed: tense forehead, shallow quick breathing, restless fidgeting hands, hunched defensive posture |
| preoccupato | 😟 Preoccupato | negativa | worried: raised inner eyebrows, tight lips, distant anxious gaze, self-soothing gestures like touching the neck or rubbing hands |
| triste | 😞 Abbattuto | negativa | dejected: downcast eyes, corners of the mouth pulled down, collapsed chest posture, slow heavy movements, sighing |
| scettico | 🤨 Scettico | negativa | skeptical: one raised eyebrow, slight head tilt, arms crossed, half-smile of doubt, evaluating gaze |
| sofferente | 😖 Sofferente | negativa | in discomfort: winced eyes, clenched jaw, a hand instinctively moving toward the source of pain, guarded stiff posture |
| riposato | 😌 Riposato | positiva | well-rested and fresh: bright open eyes, relaxed facial muscles, healthy skin tone, upright easy posture, calm unhurried movements |
| sollevato | 😮‍💨 Sollevato | positiva | deeply relieved: releasing a long-held breath, shoulders dropping from tension into ease, softening face, grateful faint smile |
| felice | 😄 Felice | positiva | genuinely happy: warm authentic smile reaching the eyes (crow's feet), lifted cheeks, open expansive body language, light movements |
| fiducioso | 😎 Fiducioso | positiva | confident: steady direct gaze, chin slightly raised, grounded stance, deliberate calm gestures, relaxed assured half-smile |
| energico | ⚡ Energico | positiva | energized: alert sparkling eyes, animated expressive face, quick springy movements, forward-leaning engaged posture |
| sereno | 🧘 Sereno | positiva | serene and at peace: soft relaxed gaze, gentle natural smile, slow even breathing, completely unclenched posture |
| orgoglioso | 🏆 Orgoglioso | positiva | quietly proud: chest slightly lifted, satisfied knowing smile, composed posture of someone who earned the result |
| entusiasta | 🤩 Entusiasta | positiva | enthusiastic: wide bright eyes, big open smile, expressive hand gestures, barely-contained excitement in the whole body |

## Le sezioni di vendita (i mattoni)

88 sezioni. Ogni sezione dice all'AI il compito preciso di quella posizione nella vendita, non «scrivi la scena 4».

### Hook di curiosità (`hook_curiosita`)

- **Obiettivo:** Aprire un loop che si chiude solo continuando a guardare.
- **Regola:** Una domanda o un'affermazione che crea un buco nella testa. Niente marca, niente prodotto, niente saluti. Massimo una frase.
- **Concetto:** Il buco di informazione: sai qualcosa che loro vogliono sapere.
- **Clip:** Primo piano del volto che parla al telefono, niente prodotto in campo.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: grande domanda (`hook_domanda`)

- **Obiettivo:** Far rispondere mentalmente «sì, e allora?» e restare.
- **Regola:** Una domanda diretta sul problema di chi guarda, formulata come se la stesse già pensando. Seconda persona.
- **Concetto:** La domanda che il pubblico si e' gia' fatto stanotte.
- **Clip:** Selfie frontale, sguardo in camera, sfondo di casa.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: grande beneficio (`hook_beneficio`)

- **Obiettivo:** Promettere il risultato prima di qualunque spiegazione.
- **Regola:** Il beneficio più grande, dichiarato in una frase concreta e misurabile. Nessun claim medico.
- **Concetto:** Il risultato prima della spiegazione.
- **Clip:** Volto + testo grande a schermo col beneficio.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: beneficio + tempo (`hook_promessa_tempo`)

- **Obiettivo:** Rendere la promessa credibile ancorandola a un tempo preciso.
- **Regola:** Beneficio + entro quanto. Il tempo dev'essere onesto e verificabile: «dalla prima notte» vale più di «subito».
- **Concetto:** Il risultato ancorato a un tempo verificabile.
- **Clip:** Volto che parla, con l'unita' di tempo scritta a schermo.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: problema riconoscibile (`hook_problema`)

- **Obiettivo:** Farsi riconoscere: «sta parlando di me».
- **Regola:** La scena esatta del problema, non la sua etichetta. Un dettaglio quotidiano che solo chi ce l'ha riconosce.
- **Concetto:** La scena esatta che solo chi ce l'ha riconosce.
- **Clip:** La scena del problema girata dal vero: camera da letto, notte, luce bassa.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: «smetti di farlo» (`hook_smetti`)

- **Obiettivo:** Interrompere un'abitudine che il pubblico ha già.
- **Regola:** «Smetti di [cosa fanno adesso] per [beneficio che cercano]». Diretto, quasi maleducato.
- **Concetto:** L'ordine di fermarsi: interrompe l'abitudine.
- **Clip:** Volto molto vicino, tono diretto, quasi maleducato.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: dimostrazione (`hook_dimostrazione`)

- **Obiettivo:** Mostrare l'effetto prima di spiegarlo.
- **Regola:** Nessuna spiegazione: si vede il prodotto fare la cosa. Il parlato commenta ciò che si vede, non lo anticipa.
- **Concetto:** Vedere batte spiegare.
- **Clip:** Macro del prodotto in azione, nessun volto, zero testo.
- **Durata:** 5s
- **Inserto b-roll:** si — l'effetto visibile nei primi due secondi (questo hook vive dell'immagine)

### Hook: testimonianza (`hook_testimonianza`)

- **Obiettivo:** Far dire il risultato a qualcuno che non vende.
- **Regola:** Frase di un cliente reale, con dettaglio specifico. Vietato inventare testimonianze: se non ce ne sono, usa un altro hook.
- **Concetto:** Lo dice chi non guadagna dal dirlo.
- **Clip:** Persona diversa dall'avatar principale, ambiente domestico.
- **Durata:** 6s
- **Inserto b-roll:** no (l'hook testimonianza vive del volto)

### Hook: paradosso (`hook_paradosso`)

- **Obiettivo:** Rompere una convinzione data per scontata.
- **Regola:** Un'affermazione che contraddice il senso comune del settore, e che poi si dimostra davvero.
- **Concetto:** Cio' che credono e' falso.
- **Clip:** Volto in camera, pausa dopo la frase.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: nuova scoperta (`hook_scoperta`)

- **Obiettivo:** Presentare qualcosa come recente e non ancora noto.
- **Regola:** «Una nuova scoperta / un nuovo metodo». Va detto cosa cambia rispetto a prima, non solo che è nuovo.
- **Concetto:** E' nuovo, e cambia le carte.
- **Clip:** Dettaglio del prodotto illuminato come una novita'.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: messaggio urgente (`hook_urgenza`)

- **Obiettivo:** Fermare lo scroll con un'informazione che sembra non poter aspettare.
- **Regola:** Tono di avviso, non di vendita. L'urgenza dev'essere dell'informazione, non dello sconto.
- **Concetto:** Un avviso, non una vendita.
- **Clip:** Volto serio, inquadratura stretta, luce naturale.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: incubo + curiosità (`hook_incubo`)

- **Obiettivo:** Aprire con la scena peggiore, per far cercare la via d'uscita.
- **Regola:** Il momento peggiore del problema, raccontato in prima persona e senza esagerare.
- **Concetto:** Il fondo del problema, in prima persona.
- **Clip:** Notte, camera buia, camera fissa.
- **Durata:** 6s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: promessa contro la concorrenza (`hook_vs_competizione`)

- **Obiettivo:** Posizionarsi contro ciò che il pubblico ha già provato.
- **Regola:** Grande promessa messa a confronto con la soluzione più comune. Nomina la categoria, mai il concorrente.
- **Concetto:** Contro cio' che hanno gia' provato.
- **Clip:** Confronto fianco a fianco fra la categoria alternativa e il prodotto.
- **Durata:** 6s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: immagina… (`hook_immagina`)

- **Obiettivo:** Far vivere il dopo prima di parlare del prodotto.
- **Regola:** «Immagina…» seguito da una scena concreta di vita quotidiana risolta. Presente, seconda persona.
- **Concetto:** Vivere il dopo prima del prodotto.
- **Clip:** Scena di vita risolta: mattina, riposati, luce calda.
- **Durata:** 6s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Hook: curiosità + identità (`hook_identita`)

- **Obiettivo:** Chiamare per nome chi deve ascoltare.
- **Regola:** Nomina l'identità del pubblico («se dormi con qualcuno che russa…») e aggiungi un elemento di curiosità.
- **Concetto:** Chiamare per nome chi deve ascoltare.
- **Clip:** Volto in camera, con il profilo scritto a schermo.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Il problema (`problema`)

- **Obiettivo:** Nominare il problema in modo che sembri più grave di come lo si vive.
- **Regola:** Descrivi il problema con una scena, non con un aggettivo. Niente statistiche inventate.
- **Concetto:** Il problema come scena, non come etichetta.
- **Clip:** B-roll del problema vissuto, senza volto che parla.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** forse — il sintomo o la scena del problema, senza il personaggio che parla (aiuta se il problema ha una scena riconoscibile)
- **Arco delle battute:**
  1. La scena del problema come la vive lui: riconoscibile al primo secondo, senza nominare il prodotto.
  2. Il costo quotidiano: cosa gli toglie ogni giorno, in concreto — sonno, energie, serenità.

### Come lo stai peggiorando (`peggiora`)

- **Obiettivo:** Mostrare che il rimedio attuale è parte del problema.
- **Regola:** Prendi ciò che il pubblico fa già per rimediare e spiega perché aggrava. Senza colpevolizzare.
- **Concetto:** Il rimedio attuale e' parte del problema.
- **Clip:** Mostra il rimedio sbagliato in uso, poi il risultato.
- **Durata:** 8s
- **Inserto b-roll:** forse — il gesto sbagliato che peggiora (aiuta se c'è un gesto da mostrare)

### E causa problemi peggiori (`conseguenze`)

- **Obiettivo:** Alzare la posta: il problema non resta dov'è.
- **Regola:** Elenca 2–3 conseguenze concrete e credibili. Vietato ogni claim medico o di malattia.
- **Concetto:** Il problema non resta dov'e'.
- **Clip:** Sequenza rapida di 2-3 conseguenze quotidiane.
- **Durata:** 8s
- **Inserto b-roll:** forse — la conseguenza visibile (aiuta se la conseguenza si vede)

### Punti dolenti riconoscibili (`pain_points`)

- **Obiettivo:** Accumulare riconoscimento fino al «sono io».
- **Regola:** Tre situazioni quotidiane specifiche, in fila, sempre in seconda persona.
- **Concetto:** Accumulare riconoscimento fino al 'sono io'.
- **Clip:** Tre micro-scene in fila, taglio secco fra una e l'altra.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** forse — il momento della giornata in cui fa male (aiuta se il dolore ha un luogo)
- **Arco delle battute:**
  1. I primi due fastidi, nominati con le parole del cliente.
  2. Il terzo fastidio, quello che non confessa a nessuno: è quello che fa annuire.

### La causa vera (`meccanismo_problema`)

- **Obiettivo:** Spostare la colpa dalla persona a un meccanismo.
- **Regola:** Spiega la causa radice in modo semplice e visivo. Deve dare sollievo: «non è colpa tua».
- **Concetto:** Non e' colpa tua: e' un meccanismo.
- **Clip:** Animazione o scheletro/x-ray che mostra cosa succede dentro.
- **Durata:** 10s × 3 battute
- **Inserto b-roll:** si — la causa fisica: dentro il corpo, l'oggetto, lo schema che spiega perché (la causa si capisce vedendola, non sentendola)
- **Arco delle battute:**
  1. La causa VERA, nominata: non il sintomo che tutti conoscono.
  2. La catena causa→sintomo, visualizzabile: cosa succede dentro, passo per passo.
  3. La conclusione che libera: finché la causa resta lì, niente di ciò che hai provato poteva funzionare.

### Perché le altre soluzioni falliscono (`perche_altri_falliscono`)

- **Obiettivo:** Bruciare le alternative prima di presentare la propria.
- **Regola:** Spiega perché ciò che hanno già provato non poteva funzionare, collegandolo alla causa vera.
- **Concetto:** Le alternative non potevano funzionare.
- **Clip:** I prodotti alternativi mostrati e scartati uno a uno.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** forse — l'alternativa che fallisce, il gesto inutile (aiuta se c'è un oggetto da mostrare)
- **Arco delle battute:**
  1. Le soluzioni già provate, elencate con rispetto: chi guarda le ha comprate davvero.
  2. Il limite tecnico comune: attaccano il sintomo, la causa resta intatta.

### L'autorità (`autorita`)

- **Obiettivo:** Dare una fonte credibile a ciò che si dirà.
- **Regola:** Presenta chi parla e perché è credibile, in una frase. Solo credenziali vere.
- **Concetto:** Chi parla, e perche' gli si crede.
- **Clip:** Mezzobusto in ambiente professionale: studio, camice, microfono.
- **Durata:** 8s
- **Inserto b-roll:** no (l'autorità è una persona che parla)

### L'incubo dell'autorità (`autorita_incubo`)

- **Obiettivo:** Rendere umano l'esperto: aveva lo stesso problema.
- **Regola:** La storia personale in prima persona, dal punto più basso.
- **Concetto:** L'esperto aveva lo stesso problema.
- **Clip:** Stesso esperto, ma in casa: registro personale.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** forse — la scena dell'incubo, senza il personaggio che parla (aiuta se l'incubo ha un'immagine)
- **Arco delle battute:**
  1. Chi è l'autorità e l'incubo professionale che ha vissuto.
  2. Cosa quell'incubo gli ha fatto capire che gli altri non vedono.

### Il viaggio per trovare la risposta (`viaggio`)

- **Obiettivo:** Far percepire fatica: la soluzione è costata qualcosa.
- **Regola:** Cosa ha provato, cosa ha fallito, dove ha cercato. Tre passaggi al massimo.
- **Concetto:** La soluzione e' costata fatica.
- **Clip:** Sequenza di ricerca: libri, laboratorio, tentativi falliti.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** forse — le tappe del viaggio, i tentativi (aiuta se il viaggio ha oggetti)
- **Arco delle battute:**
  1. I tentativi falliti, in prima persona: la frustrazione che chi guarda riconosce.
  2. Il punto di svolta del percorso: dove la ricerca cambia direzione.

### Finché ha incontrato una persona (`un_caso`)

- **Obiettivo:** Concentrare la storia su un singolo caso in cui identificarsi.
- **Regola:** Una persona sola, con gli stessi sintomi di chi guarda. Dettagli concreti.
- **Concetto:** Una persona sola in cui identificarsi.
- **Clip:** Ritratto di quella persona, dettagli concreti in campo.
- **Durata:** 8s
- **Inserto b-roll:** no (l'incontro con una persona si racconta in faccia)

### La scoperta (`scoperta`)

- **Obiettivo:** Il momento in cui si capisce cosa funziona.
- **Regola:** Il punto di svolta, raccontato come una rivelazione semplice.
- **Concetto:** Il momento in cui si capisce.
- **Clip:** Push-in lento sul dettaglio che rivela il meccanismo.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** forse — il momento della scoperta (aiuta se c'è una cosa scoperta da vedere)
- **Arco delle battute:**
  1. Il momento della scoperta, raccontato come una scena: dove, quando, cosa.
  2. Cosa rende la scoperta DIVERSA da tutto il resto: la prima volta che qualcosa ha senso.

### Perché non te l'hanno detto (`cospirazione`)

- **Obiettivo:** Spiegare perché una cosa così utile non è già nota.
- **Regola:** Interesse economico di chi guadagna dal problema. Resta sui fatti verificabili: mai accuse a soggetti nominati.
- **Concetto:** Chi guadagna dal tuo problema.
- **Clip:** Grafica seria: documenti, grafici, niente volto.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** forse — chi ci guadagna: l'oggetto, il documento, l'industria (aiuta se il «perché non te l'hanno detto» ha una forma)
- **Arco delle battute:**
  1. Chi aveva interesse a non dirtelo, senza fare nomi: il sistema, non un colpevole.
  2. Perché adesso si può sapere: cosa è cambiato.

### Studi e prove (`studi`)

- **Obiettivo:** Sostenere il meccanismo con qualcosa di controllabile.
- **Regola:** Cita solo studi reali e verificabili, con fonte. Se non ne hai, taglia la sezione: una fonte inventata uccide la campagna.
- **Concetto:** Qualcosa che si puo' controllare.
- **Clip:** Schermata dello studio reale, con fonte leggibile.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — la pagina dello studio, il grafico, il numero grande (una prova scritta si mostra)
- **Arco delle battute:**
  1. Lo studio o il dato, citato semplice: chi, dove, cosa ha misurato.
  2. Cosa significa per chi guarda: il numero tradotto in vita quotidiana.

### Ne hanno parlato qui (`media`)

- **Obiettivo:** Prestito di credibilità da testate note.
- **Regola:** Solo testate che hanno davvero parlato del tema o del prodotto.
- **Concetto:** Credibilita' presa in prestito.
- **Clip:** Loghi delle testate in sequenza, due secondi l'uno.
- **Durata:** 6s
- **Inserto b-roll:** si — i loghi o le testate, senza testo leggibile inventato («ne hanno parlato» si prova con l'immagine)

### La buona notizia (`buona_notizia`)

- **Obiettivo:** Girare il tono: esiste una via d'uscita.
- **Regola:** Frase di svolta breve. Da qui in poi il tono è di sollievo, non di allarme.
- **Concetto:** Il tono gira: si esce.
- **Clip:** Cambio di luce netto: dal buio al giorno.
- **Durata:** 6s
- **Inserto b-roll:** no (la buona notizia si dà guardando in camera)

### Il prodotto (`prodotto`)

- **Obiettivo:** Presentare la soluzione come conseguenza naturale di quanto detto.
- **Regola:** Nomina il prodotto e collegalo esplicitamente alla causa vera già spiegata.
- **Concetto:** La soluzione come conseguenza di cio' che hai detto.
- **Clip:** Il prodotto in mano, presentato per la prima volta.
- **Durata:** 8s
- **Inserto b-roll:** si — il prodotto in mano o in scena, pulito (quando entra il prodotto si vede il prodotto)

### Il meccanismo unico (`meccanismo_unico`)

- **Obiettivo:** Dare un motivo per cui funziona, diverso da tutti gli altri.
- **Regola:** Spiega COME agisce, con un nome riconoscibile per il meccanismo. Semplice, visivo, una cosa sola.
- **Concetto:** Perche' funziona, e perche' solo questo.
- **Clip:** Animazione del meccanismo con il suo nome a schermo.
- **Durata:** 10s × 3 battute
- **Inserto b-roll:** si — il meccanismo in azione: dentro, in movimento, con la scala giusta (è la parte più guardabile dell'ad)
- **Arco delle battute:**
  1. Il meccanismo, nominato: una frase che si ricorda e che nessun concorrente può dire.
  2. Come lavora dentro: la catena causa→effetto che si può vedere a occhi chiusi.
  3. Perché cambia il risultato proprio dove le alternative si fermano.

### Come si usa (`come_funziona`)

- **Obiettivo:** Togliere l'attrito: sembra facile.
- **Regola:** I passaggi reali, contati (uno, due, tre). Se sono più di tre, sono troppi.
- **Concetto:** Sembra facile perche' lo e'.
- **Clip:** Tre passaggi mostrati in tre inquadrature numerate.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — le mani che usano il prodotto, passo per passo (l'uso si mostra)
- **Arco delle battute:**
  1. I passi d'uso, uno per uno: cosa si fa la prima volta.
  2. Cosa si sente o si nota subito: il primo segnale che sta lavorando.

### È facilissimo (`facile`)

- **Obiettivo:** Abbattere l'obiezione dello sforzo.
- **Regola:** Confronta col tempo e la fatica di ciò che fanno adesso.
- **Concetto:** Meno fatica di cio' che fai adesso.
- **Clip:** Confronto di tempo: prima lunghissimo, dopo un gesto.
- **Durata:** 6s
- **Inserto b-roll:** si — il gesto semplice, in un'inquadratura sola («facile» va dimostrato, non dichiarato)

### Caratteristiche (`caratteristiche`)

- **Obiettivo:** Dare sostanza materiale al prodotto.
- **Regola:** Ogni caratteristica seguita dal suo beneficio. Solo caratteristiche vere del prodotto reale.
- **Concetto:** Ogni caratteristica col suo beneficio.
- **Clip:** Macro sulle parti del prodotto, una per caratteristica.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — il dettaglio del prodotto, macro (una caratteristica è un dettaglio da vedere)
- **Arco delle battute:**
  1. Le caratteristiche che si vedono e si toccano: materiali, misure, come è fatto.
  2. La caratteristica che spiega il prezzo: quella che di solito manca.

### Dimostrazione (`dimostrazione`)

- **Obiettivo:** Far vedere il prodotto in funzione.
- **Regola:** Si vede, non si racconta. Il parlato accompagna l'immagine.
- **Concetto:** Si vede, non si racconta.
- **Clip:** Piano fisso sul prodotto che lavora, presa diretta.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — il prodotto che fa la cosa, prima/dopo se c'è (è la dimostrazione: la clip È l'inserto)
- **Arco delle battute:**
  1. La prova in camera: cosa si vede accadere, senza parole grosse.
  2. Il dettaglio che non si può fingere: lo zoom che convince gli scettici.

### I benefici (`benefici`)

- **Obiettivo:** Tradurre il prodotto in vita quotidiana migliore.
- **Regola:** Tre benefici, ognuno come scena vissuta. Nessuna promessa di guarigione.
- **Concetto:** Il prodotto tradotto in vita quotidiana.
- **Clip:** Tre scene di vita migliorata, luce calda.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** forse — un beneficio alla volta, come scena vissuta (aiuta se il beneficio ha una scena)
- **Arco delle battute:**
  1. I due benefici più forti, come li vive il cliente nella giornata.
  2. Il beneficio inatteso: quello che non cercava, e che lo fa parlare del prodotto.

### Come sarà la tua vita (`future_pacing`)

- **Obiettivo:** Far vivere il dopo in anticipo.
- **Regola:** Futuro concreto e quotidiano, seconda persona. Un momento preciso della giornata.
- **Concetto:** Il dopo vissuto in anticipo.
- **Clip:** Mattina dopo: sveglia riposata, partner che sorride.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** forse — la vita dopo: la scena serena, senza il personaggio che parla (il futuro si immagina meglio vedendolo)
- **Arco delle battute:**
  1. La prima settimana: cosa cambia subito nella giornata.
  2. Fra un mese: la nuova normalità, descritta come una scena.

### Contro le alternative (`vs_competizione`)

- **Obiettivo:** Spostare il confronto sul terreno dove si vince.
- **Regola:** Confronta con la categoria di alternative, mai con un marchio nominato. Un solo criterio di confronto.
- **Concetto:** Il confronto sul terreno dove vinci.
- **Clip:** Split screen: categoria alternativa contro il prodotto.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — il confronto fianco a fianco (un confronto è visivo)
- **Arco delle battute:**
  1. Il confronto onesto: cosa fa l'alternativa e dove si ferma.
  2. Il punto in cui questo prodotto continua: la differenza che si tocca.

### Obiezioni (`obiezioni`)

- **Obiettivo:** Togliere il motivo per rimandare.
- **Regola:** Nomina l'obiezione con le parole del cliente e rispondi con un fatto.
- **Concetto:** Togliere il motivo per rimandare.
- **Clip:** Volto in camera che risponde diretto, come in una conversazione.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** no (le obiezioni si smontano in faccia)
- **Arco delle battute:**
  1. L'obiezione più grossa, detta ad alta voce prima che la pensi lui.
  2. La risposta concreta, con la prova — mai difensiva.

### Prova sociale: i numeri (`prova_sociale`)

- **Obiettivo:** Rendere la scelta già presa da altri.
- **Regola:** Numero di clienti o unità vendute. Solo cifre vere: un numero gonfiato è una bugia verificabile.
- **Concetto:** La scelta l'hanno gia' fatta altri.
- **Clip:** Numeri grandi a schermo su montaggio di clienti.
- **Durata:** 7s
- **Inserto b-roll:** si — i numeri grandi, le recensioni a scorrere (i numeri si vedono)

### Testimonianze (`testimonianze`)

- **Obiettivo:** Far dire il risultato a chi non vende.
- **Regola:** Testimonianze reali con dettaglio specifico. Se non ce ne sono ancora, salta la sezione.
- **Concetto:** Lo dice chi non vende.
- **Clip:** Video verticali di clienti veri, qualita' volutamente ruvida.
- **Durata:** 9s × 2 battute
- **Inserto b-roll:** no (una testimonianza senza volto non è una testimonianza)
- **Arco delle battute:**
  1. La prima voce: chi è, cosa provava prima, con le sue parole.
  2. La seconda voce: un profilo diverso, lo stesso risultato — il pattern, non il caso.

### Testimonianze identiche a te (`testimonianze_simili`)

- **Obiettivo:** Massimizzare l'identificazione: stessa età, stessa vita.
- **Regola:** Scegli testimonianze del profilo esatto del pubblico. Reali.
- **Concetto:** Stessa eta', stessa vita, stesso problema.
- **Clip:** Clienti del profilo esatto del pubblico.
- **Durata:** 9s
- **Inserto b-roll:** no (una testimonianza senza volto non è una testimonianza)

### Prima e dopo (`prima_dopo`)

- **Obiettivo:** Mostrare il salto, non descriverlo.
- **Regola:** Immagini reali dello stesso soggetto. Vietato ricostruirle in AI e presentarle come vere.
- **Concetto:** Il salto si mostra, non si descrive.
- **Clip:** Prima/dopo dello stesso soggetto, stessa inquadratura.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — il prima e il dopo affiancati o in stacco (prima/dopo esiste solo in immagine)
- **Arco delle battute:**
  1. Il prima, onesto: la situazione di partenza senza esagerare.
  2. Il dopo, col tempo dichiarato: quanto ci è voluto davvero.

### Ha funzionato per migliaia (`migliaia`)

- **Obiettivo:** Trasformare il caso singolo in regola.
- **Regola:** Dal caso raccontato prima alla platea. Numeri veri.
- **Concetto:** Dal caso singolo alla regola.
- **Clip:** Griglia di volti o di messaggi di clienti.
- **Durata:** 7s
- **Inserto b-roll:** si — tante persone, tanti pacchi, tante recensioni (la quantità è un'immagine)

### Garanzia (`garanzia`)

- **Obiettivo:** Spostare il rischio da chi compra a chi vende.
- **Regola:** Termini reali della garanzia, detti in modo semplice. Per il COD: si paga alla consegna, ed è la leva più forte che abbiamo.
- **Concetto:** Il rischio passa a chi vende.
- **Clip:** Testo grande della garanzia, voce che la legge.
- **Durata:** 6s
- **Inserto b-roll:** no (la garanzia è una card e una faccia che rassicura)

### Paghi alla consegna (`cod_fiducia`)

- **Obiettivo:** Togliere il rischio percepito del pagamento anticipato.
- **Regola:** Il contrassegno detto come vantaggio: «non paghi niente adesso, paghi al corriere quando ce l'hai in mano».
- **Concetto:** Non paghi niente adesso.
- **Clip:** Il corriere che consegna e il cliente che paga alla porta.
- **Durata:** 6s
- **Inserto b-roll:** no (pagare alla consegna è una rassicurazione detta in faccia)

### Bonus inclusi (`bonus`)

- **Obiettivo:** Alzare il valore percepito senza toccare il prezzo.
- **Regola:** Bonus realmente inclusi nell'ordine, con il loro valore.
- **Concetto:** Piu' valore senza toccare il prezzo.
- **Clip:** I bonus impilati accanto al prodotto.
- **Durata:** 6s
- **Inserto b-roll:** si — i bonus uno per uno, come oggetti (un bonus non visto non vale)

### Sconto (`sconto`)

- **Obiettivo:** Dare il motivo economico per decidere adesso.
- **Regola:** Sconto reale e attivo. Uno sconto permanente spacciato per temporaneo si vede, e brucia la fiducia.
- **Concetto:** Il motivo economico per decidere adesso.
- **Clip:** Prezzo barrato e nuovo prezzo, grande.
- **Durata:** 6s
- **Inserto b-roll:** no (il prezzo è una scritta del montaggio: un inserto qui è una clip pagata per una card)

### Urgenza / scorte (`urgenza`)

- **Obiettivo:** Togliere il «ci penso».
- **Regola:** Solo urgenza vera: scadenza reale o scorte reali.
- **Concetto:** Togliere il 'ci penso'.
- **Clip:** Contatore o magazzino che si svuota.
- **Durata:** 6s
- **Inserto b-roll:** no (l'urgenza la porta la voce)

### Presupporre l'acquisto (`presupporre`)

- **Obiettivo:** Far immaginare il pacco già arrivato.
- **Regola:** Parla del dopo-ordine come se fosse già successo: la consegna, la prima notte, il primo uso.
- **Concetto:** Il pacco e' gia' arrivato.
- **Clip:** Unboxing sul tavolo di casa.
- **Durata:** 6s
- **Inserto b-roll:** forse — il prodotto già in uso, come fosse normale (presupporre l'acquisto è vedere il dopo)

### Oppure regalalo (`regalo`)

- **Obiettivo:** Aprire una seconda occasione d'acquisto.
- **Regola:** Suggerisci la persona a cui regalarlo, con la scena del momento in cui lo riceve.
- **Concetto:** Una seconda occasione d'acquisto.
- **Clip:** La scena del regalo ricevuto.
- **Durata:** 6s
- **Inserto b-roll:** forse — il pacco che arriva a un'altra persona (aiuta se il regalo si vede)

### Copy per alzare lo scontrino (`aov`)

- **Obiettivo:** Portare dal pezzo singolo alla confezione multipla.
- **Regola:** Motivo concreto per prenderne più di uno: durata del trattamento, seconda unità, per il partner.
- **Concetto:** Dal pezzo singolo alla confezione.
- **Clip:** Confronto fra una unita' e il pacco multiplo.
- **Durata:** 6s
- **Inserto b-roll:** forse — il pacco da due, il set (solo se c'è una confezione da mostrare)

### Ogni acquisto restituisce (`altruismo`)

- **Obiettivo:** Aggiungere un motivo non economico.
- **Regola:** Solo se l'iniziativa esiste davvero.
- **Concetto:** Un motivo che non e' il prezzo.
- **Clip:** L'iniziativa reale, ripresa dal vero.
- **Durata:** 6s
- **Inserto b-roll:** forse — dove va il contributo, in immagine (aiuta se la restituzione si vede)

### Chiamata all'azione (`cta`)

- **Obiettivo:** Dire esattamente cosa fare adesso.
- **Regola:** Un verbo, un posto, un risultato. Niente elenco di opzioni: una sola azione.
- **Concetto:** Un verbo, un posto, un risultato.
- **Clip:** Volto in camera + bottone a schermo.
- **Durata:** 6s
- **Inserto b-roll:** no (la CTA è la persona che ti guarda)

### CTA con urgenza (`cta_urgenza`)

- **Obiettivo:** Chiudere unendo azione e scadenza.
- **Regola:** Azione + motivo per farlo adesso, nella stessa frase.
- **Concetto:** Azione e scadenza nella stessa frase.
- **Clip:** Volto in camera, testo con la scadenza sotto.
- **Durata:** 6s
- **Inserto b-roll:** no (la CTA è la persona che ti guarda)

### CTA per identità (`cta_identita`)

- **Obiettivo:** Far sentire chiamati i profili diversi di pubblico.
- **Regola:** «Se sei [profilo], allora…» ripetuto per due o tre profili.
- **Concetto:** Chiamare i profili uno per uno.
- **Clip:** Tre inquadrature diverse, una per profilo.
- **Durata:** 6s
- **Inserto b-roll:** no (la CTA è la persona che ti guarda)

### Seconda CTA (`cta_seconda`)

- **Obiettivo:** Riprendere chi non ha agito la prima volta.
- **Regola:** Più breve e più diretta della prima. Stessa azione, mai una diversa.
- **Concetto:** Riprendere chi non ha agito.
- **Clip:** Ripresa piu' stretta della prima CTA.
- **Durata:** 5s
- **Inserto b-roll:** no (la CTA è la persona che ti guarda)

### Anticipa lo scetticismo (`scetticismo`)

- **Obiettivo:** Dire ad alta voce ciò che stanno pensando.
- **Regola:** «So cosa stai pensando…» seguito dall'obiezione vera e da una risposta di fatto.
- **Concetto:** Dire ad alta voce cio' che pensano.
- **Clip:** Volto vicinissimo, tono confidenziale.
- **Durata:** 7s
- **Inserto b-roll:** no (anticipare lo scetticismo è un dialogo, in faccia)

### Grande promessa (`big_promise`)

- **Obiettivo:** Riassumere tutto in una frase che resta.
- **Regola:** Una frase sola, memorabile, che il cliente potrebbe ripetere a un amico.
- **Concetto:** La frase che ripeteranno a un amico.
- **Clip:** Volto fermo, silenzio dopo la frase.
- **Durata:** 6s
- **Inserto b-roll:** no (la grande promessa la fa una persona, in faccia)

### Frase di chiusura (`outro_frase`)

- **Obiettivo:** Lasciare un marchio in testa.
- **Regola:** Slogan breve e ritmato, ripetibile.
- **Concetto:** Il marchio che resta in testa.
- **Clip:** Logo + claim, due secondi.
- **Durata:** 5s
- **Inserto b-roll:** no (la chiusura è faccia)

### Per chi è (`identita_target`)

- **Obiettivo:** Escludere chi non serve, includere chi conta.
- **Regola:** Descrivi il profilo esatto del pubblico: chi si riconosce si sente scelto.
- **Concetto:** Chi si riconosce si sente scelto.
- **Clip:** Montaggio di persone del profilo esatto.
- **Durata:** 6s
- **Inserto b-roll:** no («per chi è» si dice guardando in camera)

### Informazione che spiazza (`info_shock`)

- **Obiettivo:** Dare un fatto che cambia la percezione del problema.
- **Regola:** Un fatto vero e verificabile, il più controintuitivo che hai.
- **Concetto:** Il fatto che ribalta la percezione.
- **Clip:** Grafica del dato, tenuta a schermo abbastanza da leggerla.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** forse — il dato che spiazza, in immagine (aiuta se l'informazione ha una forma)
- **Arco delle battute:**
  1. Il dato che spiazza, secco: una frase sola.
  2. Perché è vero, e cosa implica per chi guarda.

### Hook: che succede se… (`hook_cosa_succede`)

- **Obiettivo:** Aprire il buco di curiosità che si chiude solo a fine video.
- **Regola:** Una domanda-scala: «Cosa succede se […] ogni notte?» / «E se non lo sistemassi MAI?». Seconda persona, presente. Niente marca.
- **Concetto:** La domanda a cui si può rispondere solo guardando la scala fino in fondo.
- **Clip:** Lo scheletro hero nel mondo scelto, primo gradino della scala, campo largo che stabilisce.
- **Durata:** 5s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Scala: primo gradino (`scala_inizio`)

- **Obiettivo:** Il punto di partenza concreto: Giorno 1 (o quantità 1).
- **Regola:** Una frase, un'immagine fisica precisa di com'è l'inizio — spesso deludente o scomodo («Giorno 1: acqua gessosa, ti senti truffato»). Voce da swipe-file: frasi corte, niente corporate.
- **Concetto:** La scala parte dal realismo, non dalla promessa.
- **Clip:** Lo scheletro vive il gradino: stessa reference hero, situazione del Giorno 1.
- **Durata:** 6s
- **Inserto b-roll:** forse — il primo gradino, l'oggetto piccolo (la scala è visiva se ogni gradino ha una cosa)

### Scala: l'escalation (`scala_mezzo`)

- **Obiettivo:** Far salire la posta: Giorno 30 (o il gradino di mezzo). Qui si sente il cambiamento.
- **Regola:** Una frase, intensità maggiore della precedente. Un'immagine fisica per gradino, mai due idee nello stesso beat.
- **Concetto:** Ogni gradino DEVE essere più forte del precedente, o la scala crolla.
- **Clip:** Taglio diverso dal gradino prima (medio, o due-shot con comparsa che reagisce).
- **Durata:** 7s × 2 battute
- **Inserto b-roll:** forse — l'escalation: la cosa che cresce (la scala è visiva se ogni gradino ha una cosa)
- **Arco delle battute:**
  1. L'escalation: il tentativo più grosso, il fallimento più visibile.
  2. Il fondo: il momento in cui sembrava senza uscita — un attimo prima della svolta.

### La svolta: entra il prodotto (`svolta_prodotto`)

- **Obiettivo:** Il prodotto entra sulla scala con UNA svolta pulita, come causa del cambio di pendenza.
- **Regola:** Una frase sola che lega il gradino al prodotto. Non una presentazione: una causa. «Poi metti il bite, e…».
- **Concetto:** Il prodotto non si presenta: cambia la direzione della scala.
- **Clip:** Primo piano del prodotto maneggiato dallo scheletro — reference del prodotto vero allegata.
- **Durata:** 6s
- **Inserto b-roll:** si — l'ingresso del prodotto, come una rivelazione (la svolta è visiva)

### Scala: il payoff (`scala_payoff`)

- **Obiettivo:** Chiudere il loop del hook: trionfo (trasformato) o catastrofe (se non agisci).
- **Regola:** Il gradino finale (Giorno 365) risponde alla domanda d'apertura. Trionfo visivo o rovina visiva, mai tiepido.
- **Concetto:** Il buco aperto dal hook si chiude QUI, non prima.
- **Clip:** Il trionfo: lo scheletro trasformato/incoronato con chi lo ammira — o la catastrofe, a tutto quadro.
- **Durata:** 7s
- **Inserto b-roll:** si — il payoff: il risultato grande, in una immagine sola (il payoff è l'immagine finale)

### Hook: parla il cattivo (`hook_villain`)

- **Obiettivo:** Il problema personificato si presenta e rivendica il danno: massimo dramma in apertura.
- **Regola:** La struttura al negativo: «Io sono X. Io sono il motivo per cui […]». Voce del cattivo, tono compiaciuto. Il visivo mostra il danno mentre lo dice.
- **Concetto:** Il problema con una faccia fa più paura del problema descritto.
- **Clip:** Il personaggio-cattivo parla in camera nel suo ambiente; l'ambiente REAGISCE al danno che rivendica.
- **Durata:** 6s
- **Inserto b-roll:** no (i primi due secondi sono la faccia: un inserto qui apre l'ad senza nessuno)

### Io sono X (`io_sono`)

- **Obiettivo:** Il personaggio-eroe si presenta: il momento di rivelazione del character.
- **Regola:** «Io sono X» + una qualità. L'arrivo è una rivelazione: entra in scena da una direzione dichiarata, mai già lì fermo.
- **Concetto:** Ogni «io sono» è un ingresso in scena, non una didascalia.
- **Clip:** Il personaggio entra (direzione dichiarata) e guarda in camera. Tavola del personaggio riallegata.
- **Durata:** 5s
- **Inserto b-roll:** no (il cattivo si presenta in faccia)

### Io faccio Y (`io_faccio`)

- **Obiettivo:** Il meccanismo, mostrato: cosa fa fisicamente il personaggio.
- **Regola:** Una azione fisica visibile e concreta («sigillo i buchi», «apro la via aerea») — mai benefici astratti: la riga deve diventare un visivo. Il visivo è la PROVA della riga.
- **Concetto:** Il meccanismo si mostra, non si dichiara. A volume zero si deve capire lo stesso.
- **Clip:** Il personaggio COMPIE l'azione e l'ambiente reagisce (crepe che si chiudono, luce che cambia). Tre livelli di moto.
- **Durata:** 7s
- **Inserto b-roll:** si — quello che il cattivo fa, mostrato («io faccio Y» è un'azione da vedere)

### Quindi a te succede Z (`quindi_tu`)

- **Obiettivo:** La conseguenza per chi guarda: fisica, viscerale, vedibile.
- **Regola:** Seconda persona: «quindi tu dormi / lei dorme accanto a te». Conseguenza fisica, non emozione astratta.
- **Concetto:** Il ponte meccanismo → vita di chi guarda.
- **Clip:** Lo stacco sul mondo di chi guarda: la scena di vita che il meccanismo rende possibile.
- **Durata:** 6s
- **Inserto b-roll:** si — la conseguenza addosso a chi guarda («a te succede Z» si mostra)

### Le difese del nemico (`difese_nemico`)

- **Obiettivo:** Spiegare, in bocca al cattivo, perché finora non ha funzionato niente — e togliere la colpa a chi guarda.
- **Regola:** Il cattivo si vanta delle sue difese in prima persona: «ho costruito queste pareti perché il tuo sistema immunitario non mi veda». La difesa deve essere una struttura FISICA e vedibile, non un concetto: è la cosa che la soluzione dovrà rompere più avanti.
- **Concetto:** Se il nemico si è difeso, chi guarda non ha fallito: è stato ostacolato. È il momento in cui smette di sentirsi stupido e comincia ad ascoltare.
- **Clip:** Il cattivo mostra la sua difesa e la accarezza: la parete, il velo, lo strato. Si vede da cosa è fatta, perché dopo la vedremo cedere.
- **Durata:** 8s × 2 battute
- **Inserto b-roll:** si — le difese fisiche del cattivo, che poi cederanno (devono essere viste per essere viste cadere)
- **Arco delle battute:**
  1. Il cattivo si vanta della prima difesa: fisica, vedibile.
  2. La seconda difesa, quella che ha sempre funzionato: la superbia un attimo prima della caduta.

### La confessione delle alternative (`confessione`)

- **Obiettivo:** Bruciare ogni soluzione che chi guarda ha già provato, senza attaccare nessuno: la fa confessare da sola.
- **Regola:** Ogni alternativa parla in prima persona e AMMETTE il proprio limite — non il proprio male: il limite. «Sono la capsula: l'acido dello stomaco mi scioglie prima che io arrivi.» «Sono la caramella gommosa: sono soprattutto zucchero.» Un limite tecnico e verificabile per ciascuna, mai un insulto. Da due a quattro voci, non di più.
- **Concetto:** Chi guarda ha già speso soldi altrove. Finché non capisce PERCHÉ quei soldi non hanno funzionato, la tua soluzione è la prossima della lista — non la risposta.
- **Clip:** Ogni alternativa entra in scena, dice la sua riga e si ritira o cede fisicamente (si scioglie, si sgonfia, si spezza). Una per clip, stessa inquadratura per tutte: è il ritmo che fa la sequenza.
- **Durata:** 9s × 3 battute
- **Inserto b-roll:** no (la confessione la fa il personaggio, in faccia)
- **Arco delle battute:**
  1. La prima alternativa confessa il suo limite tecnico, in prima persona.
  2. La seconda confessa: un limite diverso, stessa onestà.
  3. La terza chiude il pattern: tutte fermate dallo stesso muro.

### La squadra si presenta (`squadra_ingredienti`)

- **Obiettivo:** Trasformare la lista degli ingredienti nella squadra che risolve: ognuno con un compito solo.
- **Regola:** Un ingrediente per volta, «io sono X, io faccio Y» — UN compito ciascuno, mai due. Il compito deve rispondere a una difesa nominata prima. Da tre a cinque, poi si fermano: oltre, chi guarda smette di contare.
- **Concetto:** Un ingrediente da solo è un nome. Una squadra che si assembla è una storia, e ogni membro è la risposta a un problema che hai già visto in faccia.
- **Clip:** Gli ingredienti entrano uno per uno da una direzione dichiarata e si mettono in fila: la formazione si compone sotto gli occhi. Riallega la scheda di ognuno.
- **Durata:** 10s × 3 battute
- **Inserto b-roll:** si — un ingrediente per volta, col suo compito (ogni ingrediente è un'immagine)
- **Arco delle battute:**
  1. Il primo ingrediente si presenta: UN compito, contro una difesa nominata prima.
  2. Il secondo ingrediente: compito diverso, difesa diversa.
  3. Il terzo completa la squadra: insieme coprono ciò che da soli non potevano.

### Il prodotto è il contenitore (`contenitore`)

- **Obiettivo:** Far entrare il prodotto come la cosa che TIENE la squadra, non come un nuovo personaggio.
- **Regola:** Il prodotto non si presenta e non parla: arriva e i personaggi entrano dentro di lui. Il nome del prodotto si dice una volta sola, qui. L'etichetta deve corrispondere alla foto del prodotto vero, allegata a questa clip.
- **Concetto:** Se il prodotto parla come gli altri diventa un personaggio fra tanti. Se li contiene, diventa l'unico modo di averli tutti.
- **Clip:** Il prodotto entra in scena e gli ingredienti-personaggi vengono risucchiati o salgono dentro; l'etichetta resta nitida e leggibile. Foto del prodotto allegata.
- **Durata:** 7s
- **Inserto b-roll:** si — il prodotto che contiene i personaggi (è l'immagine che chiude l'architettura)

### Non e' colpa tua (`non_e_colpa_tua`)

- **Obiettivo:** Togliere la colpa di dosso a chi guarda, e spostarla sulla causa vera.
- **Regola:** Una riga sola, detta piano: non ha fallito lei, sono falliti i rimedi. Mai una scusa, mai consolazione: una spiegazione. Va prima della meta' dell'ad.
- **Concetto:** Il trasferimento di colpa: e' il battito che trasforma un'ad d'ansia in un'ad che vende.
- **Clip:** Primo piano fermo, nessun movimento di camera: qui la frase deve pesare piu' dell'immagine.
- **Durata:** 8s
- **Inserto b-roll:** no (è un momento emotivo: la faccia vende)

### Lo specchio (`specchio`)

- **Obiettivo:** Far sentire riconosciuto chi guarda, prima di vendere qualunque cosa.
- **Regola:** Si nomina il TRATTO, mai la condizione. Niente prodotto, niente beneficio, niente marca. Una descrizione cosi' precisa che chi guarda si ferma perche' e' sua.
- **Concetto:** Nessuno scorre oltre una descrizione accurata di se' stesso.
- **Clip:** Volto in camera, luce morbida, niente prodotto in campo.
- **Durata:** 6s
- **Inserto b-roll:** no (lo specchio è chi guarda che si riconosce nel volto)

### Il rituale (`rituale`)

- **Obiettivo:** Attaccare al prodotto un gesto piccolo e ripetibile.
- **Regola:** Dieci secondi, dentro un'abitudine che c'e' gia'. Non una pratica nuova da imparare: una da agganciare. Senza rituale non c'e' storia di ritenzione, e senza ritenzione non c'e' secondo acquisto.
- **Concetto:** Un gesto ripetuto diventa un'identita': il prodotto e' la scheda elettorale.
- **Clip:** Le mani che fanno il gesto, in tempo reale, senza tagli.
- **Durata:** 6s
- **Inserto b-roll:** si — il gesto del rituale, le mani, la routine (un rituale è un gesto)

### L'invito (`appartenenza`)

- **Obiettivo:** Chiudere con un invito, non con un comando.
- **Regola:** «Spero che ti unisca a noi», mai «compra ora». Il «tu» diventa «noi». Un imperativo qui spezza in un secondo il minuto passato a far sentire visto qualcuno.
- **Concetto:** L'arco dell'identita' si chiude sull'appartenenza: si entra, non si acquista.
- **Clip:** Piu' persone, o la comunita' mostrata: l'unico punto dell'arco in cui il singolo esce dal campo.
- **Durata:** 6s
- **Inserto b-roll:** no (l'invito lo fa una persona)

### Drop-in (a meta' frase) (`drop_in`)

- **Obiettivo:** Entrare nella conversazione sulla frase piu' interessante, senza contesto.
- **Regola:** La prima frase deve funzionare con zero contesto: e' tutto il provino. Si comincia a meta' discorso, come se il taglio fosse di un montatore. Niente presentazioni, niente saluti, niente «oggi parliamo di».
- **Concetto:** Chi guarda non e' il destinatario: sta origliando, e per questo si sporge.
- **Clip:** Due microfoni, campo largo sul tavolo, la conversazione gia' cominciata.
- **Durata:** 6s
- **Inserto b-roll:** no (il drop-in è una persona che entra a metà frase)

### Il fatto che autorizza (`fatto_che_autorizza`)

- **Obiettivo:** Rendere credibile l'affermazione con un numero o una credenziale, subito.
- **Regola:** Uno solo per ad, e presto. Senza, il ribaltamento e' un'opinione contraria; con, e' un fatto. Deve essere verificabile: un numero inventato qui non fallisce, convince.
- **Concetto:** Un numero regge tutto il meccanismo. E' la licenza per dire il resto.
- **Clip:** L'ospite che lo dice, con il numero anche in sovrimpressione.
- **Durata:** 6s
- **Inserto b-roll:** forse — il fatto, in immagine: il numero, il documento (aiuta se il fatto ha una forma)

### La reazione del conduttore (`reazione`)

- **Obiettivo:** Incidere la prova sociale dentro la clip.
- **Regola:** La pausa, poi «aspetta, ripeti quel numero». Il conduttore chiede quello che sta pensando chi guarda. Non aggiunge informazione: aggiunge il permesso di stupirsi.
- **Concetto:** Uno strato, non un battito autonomo: senza un meccanismo sotto e' una faccia stupita davanti al nulla.
- **Clip:** Stacco sul conduttore, reazione vera, nessuna battuta scritta a effetto.
- **Durata:** 5s
- **Inserto b-roll:** no (la reazione è un volto)

### Atterraggio morbido (`atterraggio_morbido`)

- **Obiettivo:** Chiudere senza che la conversazione diventi una promozione.
- **Regola:** La chiusura e' una scelta, non un comando. Il prodotto entra nella SOVRIMPRESSIONE e nella didascalia, mai nel parlato: ogni battuta che vende uccide l'illusione di origliare.
- **Concetto:** La conversazione vende il meccanismo, la grafica vende il prodotto.
- **Clip:** I due che chiudono il discorso; il logo e il bottone solo in sovrimpressione.
- **Durata:** 6s
- **Inserto b-roll:** no (l'atterraggio è la voce che si abbassa, in faccia)

### Il conteggio (`il_conteggio`)

- **Obiettivo:** Promettere una lista numerata, e impegnarsi sul numero.
- **Regola:** Il numero si dichiara nella prima riga: 5, 7 o 10. Un «i migliori» senza numero non apre nessuna lacuna.
- **Concetto:** Un numero dichiarato e un ordine nascosto chiedono di essere completati.
- **Clip:** Testo grande sul numero, prodotto appena accennato.
- **Durata:** 5s
- **Inserto b-roll:** si — il conteggio che sale, gli oggetti che si accumulano (contare è vedere)

### La lacuna (`la_lacuna`)

- **Obiettivo:** Aprire un buco che chi guarda non puo' chiudere da solo.
- **Regola:** La scelta sbagliata, l'ingresso a sorpresa, il criterio che manca. Si lascia aperto APPOSTA: l'ad non risponde, la pagina risponde.
- **Concetto:** Non «dovrei comprarlo», ma «quale prendo». La domanda cambia, e con lei il tipo di clic.
- **Clip:** Il confronto mostrato, senza vincitore in campo.
- **Durata:** 6s
- **Inserto b-roll:** forse — il buco, lo spazio vuoto (aiuta se la mancanza si vede)

### L'assaggio (`assaggio`)

- **Obiettivo:** Far vedere una voce della lista, per provare che la lista esiste.
- **Regola:** Una sola posizione, e deve sorprendere davvero. Una rivelazione prevedibile insegna a saltare la lista successiva.
- **Concetto:** Una lista promessa e mai assaggiata e' una promessa; una assaggiata e' una prova.
- **Clip:** Un solo elemento in primo piano, gli altri sfocati o coperti.
- **Durata:** 5s
- **Inserto b-roll:** forse — un pezzo del risultato (aiuta se l'assaggio è visivo)

### Vendi il clic, non il prodotto (`vendi_il_clic`)

- **Obiettivo:** Portare sulla pagina, senza chiudere la vendita nell'ad.
- **Regola:** Nessun prezzo, nessuna offerta, nessuna classifica: quello e' il lavoro della pagina. Un'ad che comincia a classificare fa il lavoro della pagina in un decimo dello spazio.
- **Concetto:** Un lavoro per strato: l'ad vende il clic, la lista chiude.
- **Clip:** Il gesto verso il link, o solo la sovrimpressione con il richiamo alla lista.
- **Durata:** 5s
- **Inserto b-roll:** no (vendere il clic è guardare in camera)

## I flow di vendita

Un flow è solo l'ordine delle sezioni: l'ordine in cui le informazioni devono arrivare perché qualcuno compri.

### Causa nascosta + storia dell'esperto (`root_cause_story`)

- **Fonte:** Ear Wax Remover — 25M views in 6 mesi
- **Quando:** Il pubblico convive col problema da anni e ha già provato rimedi sbagliati. Il flow più forte per il russamento.
- **Durata:** ~100s · **battute:** 13
- **Sequenza:** Hook: «smetti di farlo» → Come lo stai peggiorando → E causa problemi peggiori → La buona notizia → Finché ha incontrato una persona → La causa vera → L'autorità → Il prodotto → Prova sociale: i numeri → Sconto → CTA con urgenza

### Testimonianze + meccanismo (`testimonianze_meccanismo`)

- **Fonte:** Weight Loss Pets — 3.1M views in 7 mesi
- **Quando:** Quando hai già clienti soddisfatti e prima/dopo veri da mostrare.
- **Durata:** ~88s · **battute:** 11
- **Sequenza:** Hook: grande domanda → Testimonianze → I benefici → Il meccanismo unico → Prova sociale: i numeri → Sconto → Chiamata all'azione

### Metodo facile + autorità (`opportunita_facile`)

- **Fonte:** Amazon FBA Workshop — 22M views in 12 mesi
- **Quando:** Quando la barriera è «sarà complicato».
- **Durata:** ~82s · **battute:** 11
- **Sequenza:** Hook di curiosità → Testimonianze → È facilissimo → L'autorità → Testimonianze identiche a te → Il prodotto → Contro le alternative → Bonus inclusi → CTA con urgenza

### Identità + contro la concorrenza (`identita_vs_competizione`)

- **Fonte:** Coolina Knives — 11M views in 5 mesi
- **Quando:** Mercato affollato: il pubblico conosce già le alternative.
- **Durata:** ~85s · **battute:** 11
- **Sequenza:** Hook: curiosità + identità → Contro le alternative → Come sarà la tua vita → Il meccanismo unico → Sconto → Oppure regalalo → CTA con urgenza

### Cosa c'è dentro (cospirazione) (`cospirazione_ingredienti`)

- **Fonte:** Ritual Multivitamin — 18M views in 4 anni
- **Quando:** Quando il concorrente ha un difetto reale e documentabile.
- **Durata:** ~128s · **battute:** 15
- **Sequenza:** Informazione che spiazza → Perché non te l'hanno detto → Contro le alternative → Perché non te l'hanno detto → Il prodotto → Il meccanismo unico → Studi e prove → Per chi è

### Dimostrazione pura (`demo_pura`)

- **Fonte:** GloLabs Cleo — 3M views in 7 mesi
- **Quando:** Quando il prodotto fa una cosa che si VEDE. Poco parlato, molto visivo.
- **Durata:** ~91s · **battute:** 11
- **Sequenza:** Hook: dimostrazione → Testimonianze → Informazione che spiazza → I benefici → Il meccanismo unico → Chiamata all'azione

### Beneficio → promessa (`beneficio_promessa`)

- **Fonte:** Hello Fresh — 8.3M views in 3 mesi
- **Quando:** Prodotto semplice, beneficio immediato da spiegare.
- **Durata:** ~63s · **battute:** 9
- **Sequenza:** Hook: grande beneficio → Come si usa → Il prodotto → I benefici → Grande promessa → Sconto → Chiamata all'azione

### VSL completa (storia lunga) (`vsl_completa`)

- **Fonte:** UMZU Redwood — 19M views in 3 anni
- **Quando:** Il flow più lungo e completo: pubblico freddo, prodotto che va spiegato.
- **Durata:** ~180s · **battute:** 21
- **Sequenza:** Hook: grande domanda → I benefici → Il meccanismo unico → L'incubo dell'autorità → Punti dolenti riconoscibili → Il viaggio per trovare la risposta → La scoperta → La causa vera → Ha funzionato per migliaia → I benefici → CTA con urgenza

### Impossibile senza il prodotto (`problema_impossibile`)

- **Fonte:** Barton Diabetes — 15M views in 2 anni
- **Quando:** Quando il pubblico prova ad arrangiarsi da solo.
- **Durata:** ~85s · **battute:** 11
- **Sequenza:** Hook: grande beneficio → Il problema → Perché le altre soluzioni falliscono → Contro le alternative → L'autorità → I benefici → Chiamata all'azione

### Testimonianza → opportunità (`testimonianza_opportunita`)

- **Fonte:** Dropshipping Course — 2.6M views in 4 anni
- **Quando:** Quando la prova sociale è l'asset più forte che hai.
- **Durata:** ~90s · **battute:** 12
- **Sequenza:** Hook: testimonianza → Punti dolenti riconoscibili → È facilissimo → Come si usa → Chiamata all'azione → Contro le alternative → Testimonianze → CTA con urgenza

### Testimonianza + scetticismo anticipato (`testimonianza_scetticismo`)

- **Fonte:** Dropshipping #2 — 3M views in 2 anni
- **Quando:** Offerta che sembra troppo bella: lo scetticismo va affrontato subito.
- **Durata:** ~36s · **battute:** 6
- **Sequenza:** Hook: testimonianza → Anticipa lo scetticismo → È facilissimo → Seconda CTA → Urgenza / scorte → CTA con urgenza

### Incubo + autorità credibile (`incubo_autorita`)

- **Fonte:** Visionary Profits — 2.4M views in 6 mesi
- **Quando:** Quando serve un esperto con la faccia e un messaggio urgente.
- **Durata:** ~84s · **battute:** 10
- **Sequenza:** Hook: incubo + curiosità → L'autorità → Il meccanismo unico → I benefici → Perché non te l'hanno detto → CTA con urgenza

### Scoperta + valori (`scoperta_valori`)

- **Fonte:** Earth Breeze — 264K views in 4 mesi
- **Quando:** Quando il prodotto ha una ragione etica vera oltre al beneficio.
- **Durata:** ~55s · **battute:** 8
- **Sequenza:** Hook: nuova scoperta → Come si usa → Caratteristiche → Garanzia → CTA per identità → Ogni acquisto restituisce

### Promessa → caratteristiche → garanzia (`promessa_caratteristiche`)

- **Fonte:** The Ridge — 7.2M views in 2 anni
- **Quando:** Prodotto fisico ben fatto: si vende sulla qualità.
- **Durata:** ~64s · **battute:** 8
- **Sequenza:** Hook: promessa contro la concorrenza → Caratteristiche → Il meccanismo unico → Garanzia → Grande promessa

### Immagina + offerta piena (`immagina_offerta`)

- **Fonte:** 4 Patriots — 1.9M views in 3 anni
- **Quando:** Quando la chiusura è la parte forte: bonus, garanzia, scorte.
- **Durata:** ~92s · **battute:** 13
- **Sequenza:** Hook: immagina… → Caratteristiche → Presupporre l'acquisto → I benefici → Testimonianze → Garanzia → Sconto → Bonus inclusi → Chiamata all'azione → Urgenza / scorte

### Dimostrazione + obiezioni (`demo_obiezioni`)

- **Fonte:** Foam Cleaner — 3.5M views in 6 mesi
- **Quando:** Il flow più corto che converte: quattro sezioni.
- **Durata:** ~43s · **battute:** 6
- **Sequenza:** Hook: dimostrazione → I benefici → Obiezioni → Sconto

### Scoperta + dolore quotidiano (`scoperta_dolore`)

- **Fonte:** Portable Neck Massager — 1.1M views in 3 mesi
- **Quando:** Problema fisico quotidiano, soluzione immediata.
- **Durata:** ~59s · **battute:** 8
- **Sequenza:** Hook: nuova scoperta → Punti dolenti riconoscibili → Come si usa → I benefici → Urgenza / scorte

### Beneficio + garanzia (`beneficio_garanzia`)

- **Fonte:** Bombas Socks — 1.3M views in 5 mesi
- **Quando:** Prodotto semplice dove il rischio percepito è tutto.
- **Durata:** ~33s · **battute:** 5
- **Sequenza:** Hook: grande beneficio → Come si usa → Garanzia → Sconto

### Grande idea (UGC) (`big_idea_ugc`)

- **Fonte:** Whoop UGC — 2.6M views in 2 mesi
- **Quando:** Formato UGC breve, una sola idea forte.
- **Durata:** ~44s · **battute:** 6
- **Sequenza:** Hook: promessa contro la concorrenza → Informazione che spiazza → Caratteristiche → CTA per identità

### Beneficio → perché ti serve (`beneficio_vs_competizione`)

- **Fonte:** Whoop Celebrity — 6.5M views in 8 mesi
- **Quando:** Pubblico che conosce già la categoria.
- **Durata:** ~51s · **battute:** 7
- **Sequenza:** Hook: grande beneficio → Il prodotto → Contro le alternative → I benefici → Chiamata all'azione

### Domanda → informazione shock (`domanda_meccanismo`)

- **Fonte:** Sundays Dog Food — 1.7M views in 12 mesi
- **Quando:** Quando hai un fatto che ribalta la percezione del problema.
- **Durata:** ~72s · **battute:** 9
- **Sequenza:** Hook: grande domanda → Informazione che spiazza → Contro le alternative → Il meccanismo unico → Frase di chiusura

### Sfida + prova sociale (`sfida_prova`)

- **Fonte:** Snow Teeth White — 5.6M views in 4 mesi
- **Quando:** Quando il risultato si vede in poco tempo ed è misurabile.
- **Durata:** ~84s · **battute:** 11
- **Sequenza:** Hook: beneficio + tempo → Contro le alternative → I benefici → Come si usa → Prova sociale: i numeri → Testimonianze → Chiamata all'azione

### Problema visivo + meccanismo (`problema_visivo`)

- **Fonte:** Ear Wax Remover #2 — 3.7M views in 4 mesi
- **Quando:** Quando il problema si può mostrare da vicino.
- **Durata:** ~108s · **battute:** 14
- **Sequenza:** Hook: problema riconoscibile → Grande promessa → Dimostrazione → Il meccanismo unico → Prova sociale: i numeri → Sconto → Come si usa → Contro le alternative → Chiamata all'azione

### Paradosso + un solo trucco (`paradosso_trucco`)

- **Fonte:** VShred Weight Loss — 17M views in 2 anni
- **Quando:** Quando il pubblico è convinto di una cosa falsa.
- **Durata:** ~101s · **battute:** 12
- **Sequenza:** Hook: paradosso → La causa vera → Il meccanismo unico → Il prodotto → Studi e prove → È facilissimo → Chiamata all'azione

### Messaggio urgente + cospirazione (`urgenza_cospirazione`)

- **Fonte:** T2 Diabetes Lead — 15M views in 1 anno
- **Quando:** Lead generation su pubblico molto freddo. Da maneggiare con cura: niente claim medici.
- **Durata:** ~90s · **battute:** 11
- **Sequenza:** Hook: messaggio urgente → La causa vera → Perché le altre soluzioni falliscono → Perché non te l'hanno detto → Ha funzionato per migliaia → Chiamata all'azione → Urgenza / scorte

### Un trucco semplice + scienza (`trucco_semplice`)

- **Fonte:** Vision Lead — 25M views in 4 mesi
- **Quando:** Quando il meccanismo ha una base scientifica reale da citare.
- **Durata:** ~114s · **battute:** 14
- **Sequenza:** Hook: nuova scoperta → La causa vera → La scoperta → Contro le alternative → Ne hanno parlato qui → Chiamata all'azione → Testimonianze identiche a te → Perché non te l'hanno detto → Urgenza / scorte

### Promessa + nuovo studio (`promessa_studio`)

- **Fonte:** Metabolism Lead — 25M views in 6 mesi
- **Quando:** Il flow più lungo per pubblico freddo con una scoperta da raccontare.
- **Durata:** ~129s · **battute:** 16
- **Sequenza:** Hook: grande beneficio → L'autorità → La scoperta → Prova sociale: i numeri → Il viaggio per trovare la risposta → Punti dolenti riconoscibili → Perché le altre soluzioni falliscono → Testimonianze identiche a te → Perché non te l'hanno detto → Chiamata all'azione → Urgenza / scorte

### Recensione dal vivo (`recensione_dal_vivo`)

- **Fonte:** Huel — 1.5M views in 4 mesi
- **Quando:** Formato «lo provo mentre parlo»: molto adatto all'UGC.
- **Durata:** ~109s · **battute:** 14
- **Sequenza:** Hook: beneficio + tempo → Punti dolenti riconoscibili → Come sarà la tua vita → Obiezioni → Il prodotto → Informazione che spiazza → Dimostrazione → I benefici

### Problema + promessa con numero (`problema_statistica`)

- **Fonte:** Manual Hair Loss — 1.4M views in 12 mesi
- **Quando:** Flow corto quando hai un dato reale da citare.
- **Durata:** ~33s · **battute:** 5
- **Sequenza:** Hook: problema riconoscibile → Grande promessa → Studi e prove → Presupporre l'acquisto

### Dolore → soluzione → scontrino (`dolore_soluzione_aov`)

- **Fonte:** Vegamour Hair Serum — 1.1M views in 5 mesi
- **Quando:** Quando serve alzare il valore dell'ordine, non solo convertirlo.
- **Durata:** ~73s · **battute:** 10
- **Sequenza:** Hook: problema riconoscibile → Punti dolenti riconoscibili → Il prodotto → Come sarà la tua vita → Copy per alzare lo scontrino → Come si usa → Copy per alzare lo scontrino

### COD Italia (nostro) (`cod_italia`)

- **Fonte:** Adattamento per il contrassegno italiano
- **Quando:** Il flow di casa: sfrutta il contrassegno come leva di fiducia, che negli USA non esiste.
- **Durata:** ~151s · **battute:** 18
- **Sequenza:** Hook: problema riconoscibile → Punti dolenti riconoscibili → La causa vera → Il prodotto → Il meccanismo unico → Dimostrazione → Testimonianze → Obiezioni → Paghi alla consegna → CTA con urgenza

### Che succede se… (scala skeleton) (`skeleton_scala`)

- **Fonte:** Viral «What happens if you ___?» Shorts — formato Starpop skeleton-ads
- **Quando:** Prodotto che si accumula con l'uso quotidiano (trasformazione) o status quo che peggiora (costo dell'inazione). Voce-prima: narrazione intera, clip mute. Stili: famiglia skeleton.
- **Durata:** ~44s · **battute:** 7
- **Sequenza:** Hook: che succede se… → Scala: primo gradino → Scala: l'escalation → La svolta: entra il prodotto → Scala: il payoff → CTA con urgenza

### Io sono X (personaggi parlanti) (`io_sono_x`)

- **Fonte:** Formato Starpop talking-object — struttura «I am X. I do Y. So Z.»
- **Quando:** Quando il prodotto/ingrediente può diventare un personaggio. Modulare: uno o più personaggi, ognuno col suo giro io sono → faccio → quindi. Variante «cattivo→eroe»: si apre con hook_villain. Stili: oggetto parlante, 3D educativo, famiglia clay.
- **Durata:** ~38s · **battute:** 6
- **Sequenza:** Hook: parla il cattivo → Io sono X → Io faccio Y → Quindi a te succede Z → Il prodotto → CTA con urgenza

### Il monologo del cattivo (completo) (`monologo_cattivo`)

- **Fonte:** Parassiti («siamo i tuoi parassiti, viviamo qui da anni») — 93 giorni in aria, pagina con 193 ad attive
- **Quando:** L'architettura più forte dell'animazione, e la più lunga: il problema si presenta in prima persona, spiega come fa il danno, si vanta delle difese che ha costruito, poi ogni soluzione già provata confessa il proprio limite, gli ingredienti si presentano come squadra e il prodotto li contiene. Serve un prodotto con più ingredienti e un pubblico che ha già provato altro. Stili: famiglia clay, meccanismo in CGI, animazione.
- **Durata:** ~111s · **battute:** 14
- **Sequenza:** Hook: parla il cattivo → Io faccio Y → Quindi a te succede Z → Le difese del nemico → La confessione delle alternative → La squadra si presenta → Il prodotto è il contenitore → Garanzia → Urgenza / scorte

### Il processo alle alternative (`processo_confessioni`)

- **Fonte:** Mullein («ho messo sotto processo ogni prodotto: ecco cosa hanno confessato») — 107 giorni in aria
- **Quando:** Mercato affollato in cui chi guarda ha già comprato due o tre alternative e nessuna ha funzionato. È la sezione «soluzioni fallite» portata a fare da spina dorsale di tutta l'ad, recitata come un'aula di tribunale. Più corto del monologo e più facile da girare: le voci si somigliano, quindi le clip si riusano.
- **Durata:** ~110s · **battute:** 13
- **Sequenza:** Hook: promessa contro la concorrenza → La confessione delle alternative → La confessione delle alternative → Il meccanismo unico → Il prodotto è il contenitore → Prova sociale: i numeri → CTA con urgenza

### Paura -> non e' colpa tua -> meccanismo -> controllo (`paura_agency`)

- **Fonte:** The Xstance (solette) - 429 giorni; MLab Flexi-Knee - 1.000 giorni; Red Rock - 1.985 giorni
- **Quando:** Traffico freddo con un problema urgente e nominabile. Si distingue da «causa nascosta + storia dell'esperto» su due punti che sono tutta la differenza fra un'ad d'ansia e un'ad che vende: c'e' il trasferimento di colpa (prima della meta'), e si chiude sul controllo invece che sullo sconto - niente urgenza, niente catastrofe. Piano della piramide: corpo o sicurezza, quindi prova pesante e regole sanitarie al massimo.
- **Durata:** ~131s · **battute:** 15
- **Sequenza:** Hook: «smetti di farlo» → E causa problemi peggiori → La causa vera → Non e' colpa tua → Perché le altre soluzioni falliscono → Il prodotto → Il meccanismo unico → Garanzia → Testimonianze

### Visto -> distanza -> rituale -> appartenenza (`identita_rituale`)

- **Fonte:** ZOX (bracciali) - 407 giorni, punteggio 91; Inner Mileage - 921 giorni; Veinci - 650 giorni
- **Quando:** Mercati dove ogni affermazione e' gia' stata fatta due volte: non si vende cosa fa il prodotto, si vende chi e' chi lo usa. Nessuna affermazione sanitaria, quindi niente da farsi segnalare. Chiude con un INVITO: un imperativo qui spezza l'arco proprio sul CTA.
- **Durata:** ~50s · **battute:** 7
- **Sequenza:** Lo specchio → Il problema → Finché ha incontrato una persona → Il prodotto → Il rituale → L'invito

### Podcast: drop-in -> tensione -> meccanismo -> atterraggio (`podcast_origliato`)

- **Fonte:** Naked Harvest - 45 giorni, punteggio 91; Zapply - 46 giorni contro i 9 e 10 delle due sorelle uscite lo stesso mese
- **Quando:** Traffico freddo che salta tutto cio' che sembra un'ad. Il set non e' il vantaggio: tre ad dello stesso brand con lo stesso studio e la stessa offerta hanno fatto 46, 10 e 9 giorni - e' cambiato solo il MOTIVO per cui quella conversazione esisteva. Il prodotto non entra mai nel parlato.
- **Durata:** ~89s · **battute:** 11
- **Sequenza:** Drop-in (a meta' frase) → Il fatto che autorizza → La reazione del conduttore → La causa vera → Il meccanismo unico → Il rituale → Atterraggio morbido

### Il feeder della lista: conteggio -> lacuna -> assaggio -> clic (`listicle_feeder`)

- **Fonte:** Prime Men's Health (ERODUS) - cinque varianti insieme, tutte a punteggio 100; Women's Wellness - 135 giorni
- **Quando:** Chi sta gia' confrontando le opzioni. L'ad e' corta e usa e getta, la pagina numerata e' l'asset che dura mesi: si ruotano pacchi di creativita' contro una pagina ferma. Ed e' l'unico flow del catalogo in cui l'ad NON deve chiudere la vendita.
- **Durata:** ~21s · **battute:** 4
- **Sequenza:** Il conteggio → La lacuna → L'assaggio → Vendi il clic, non il prodotto

## Gli stili visivi

Il blocco immagine APRE ogni prompt, verbatim. Messo in coda il modello lo tratta come una nota a margine.

### 🤳 UGC reale (`ugc`)

*Una persona vera che parla al telefono.*

**Quando:** Il formato base della prova sociale: testimonianza, routine serale, prima/dopo.

Serve un avatar: sì

Blocco immagine:

```
Authentic UGC style: shot on a smartphone, natural home lighting, slight grain, slightly imperfect half-body framing, lived-in Italian home interior. No studio aesthetics, no set styling.
```

Blocco video:

```
Natural homemade-video motion, nearly static camera with subtle selfie-style micro shake, spontaneous expressions.
```

**Anti-deriva:** Shot on a phone by the person themselves — slightly off-centre framing, natural window light with visible falloff, real lived-in clutter in the background, sensor grain in the shadows. No colour grading, no rim light, no styled set.

**Camera:** Arm's-length selfie camera held slightly above eye level, waist-up framing — a genuine handheld selfie angle, never a tripod-height studio shot.

| movimento | come | resa |
|---|---|---|
| Parla guardando in camera | the person talks straight to the lens, subtle handheld micro-shake, spontaneous expression | buona |
| Mostra il prodotto in mano | the person raises the product into frame and holds it toward the lens | buona |
| Si sposta in un'altra stanza | the person walks while holding the phone | media |

| sintomo | rimedio |
|---|---|
| Esce uno spot: luce perfetta, fondo pulito | Rimetti il blocco di fisicità: «no colour grading, no rim light, no styled set» e chiedi disordine reale sul fondo. |
| Il volto cambia fra una scena e l'altra | Questo formato vive sull'avatar: senza foto di riferimento bloccate ogni clip è un'altra persona. Lo Studio rifiuta la generazione se il motore non accetta riferimenti. |
| Le mani stringono un prodotto che non è il tuo | Dichiara le mani nella scena (`prodotto` o `libere`). Se non lo fai, il modello ci mette qualcosa. |

**Motori consigliati:** immagine `—`, video `google/veo3-fast`

### 📦 Unboxing (`unboxing`)

*Apre il pacco, prova il prodotto, verdetto.*

**Quando:** Il flusso del tutorial MaxFusion: arrivo del pacco → prova → risultato 24 ore dopo.

Serve un avatar: sì

Blocco immagine:

```
Living-room unboxing scene: cardboard package, hands in the foreground, product clearly visible and faithful to the real one, window light, realistic smartphone photography style.
```

Blocco video:

```
Realistic hand gestures on the package and product, fixed propped-up camera, calm pacing.
```

**Anti-deriva:** Real cardboard and real product, photographed on a phone propped against something — window light from one side, real table surface with its own marks, hands with real skin texture.

**Camera:** Phone propped up and static: a fixed top-down framing on the table, or a fixed frontal framing on the torso. Hands enter the frame; the camera never moves.

| movimento | come | resa |
|---|---|---|
| Mani che aprono il pacco | hands open the cardboard package, the flaps lifting, camera locked off | buona |
| Prodotto sollevato verso l'obiettivo | hands lift the product toward the lens and turn it slowly | buona |

| sintomo | rimedio |
|---|---|
| Il prodotto dentro la scatola non è il tuo | Allega la foto reale come riferimento in ogni scena dell'unboxing, non solo nella prima. |
| Le mani hanno sei dita | Tieni le mani a una sola azione per clip e riduci la durata: più cose fanno, più si sfaldano. |

### 🎙 Podcast clip (`podcast`)

*Spezzone d'intervista con microfono.*

**Quando:** Autorevolezza: il consiglio dell'esperto che sembra rubato a un episodio vero.

Serve un avatar: sì · due voci (conduce: intervistatore; risponde: ospite)

Blocco immagine:

```
Podcast studio frame: dynamic microphone in the foreground, headphones, warm soft lighting, dark background with acoustic panels and a soft neon sign, frontal half-body framing.
```

Blocco video:

```
Static podcast shot with occasional cuts, the subject talks into the microphone with minimal gesturing.
```

**Anti-deriva:** A real room with acoustic treatment and practical lights — the microphone is a real dynamic mic with its own weight and shadow, the background falls into darkness. Cinematic but not glossy.

**Camera:** Fixed frontal camera, waist-up, a podcast microphone in the foreground slightly out of focus. One single framing per scene.

| movimento | come | resa |
|---|---|---|
| Parla al microfono | the subject talks into the microphone, minimal gesturing, camera locked off | buona |
| Si sporge in avanti sulla frase forte | the subject leans toward the microphone on the key line | buona |

| sintomo | rimedio |
|---|---|
| Il microfono si deforma o sparisce | Tienilo in primo piano e fuori fuoco: descriverlo in dettaglio lo fa inventare. |
| Sembra uno studio TV | «the background falls into darkness», niente luci colorate a parte una insegna al neon soffusa. |

**Motori consigliati:** immagine `—`, video `google/veo3-fast`

### 🦴 X-Ray con organi (`skeleton` · famiglia skeleton)

*Corpo traslucido: scheletro + organi che brillano.*

**Quando:** Salute, corpo, integratori, «cosa succede dentro di te». Perfetto per il russamento: si VEDE la via aerea.

Serve un avatar: no

Blocco immagine:

```
A translucent glowing anatomical human body revealing the full white skeleton PLUS visible internal organs (heart, lungs, intestines) glowing red and orange through a blue-tinted translucent skin outline, with large expressive cartoon eyes. Same character in every beat. Clean sci-fi medical 3D render, cool blue translucent body with warm organ glow, soft rim light.
```

Blocco video:

```
Clean sci-fi medical 3D animation: the affected area pulses and glows while the voiceover explains, slow push-in camera. Silent clip: the narration is laid over in the edit.
```

**Anti-deriva:** The body is translucent and volumetric - light passes through it, the organs glow from within. Not a flat medical diagram, not an overlay on a photo. Large expressive cartoon eyes: emotive, lovable, never scary.

**Camera:** One framing per beat, tight on the body area the current line is describing. Real environment with an x-ray glow, or a clean blue backdrop.

| movimento | come | resa |
|---|---|---|
| La zona pulsa mentre la voce spiega | the glowing area pulses in rhythm while everything else holds | buona |
| Spinta lenta sulla zona | slow push-in toward the glowing area | buona |

| sintomo | rimedio |
|---|---|
| Esce un diagramma medico piatto | «translucent and volumetric, light passes through» — e gli occhi cartoon grandi: senza, diventa spaventoso invece che adorabile. |
| Il personaggio cambia fra i beat | Character sheet VERBATIM in ogni prompt + la reference hero riallegata. Mai derivare un beat dall'output del precedente: la deriva si accumula. |
| Due idee nello stesso beat | Una riga di voce = un beat = un gradino della scala. Due idee ammazzano il ritmo. |

### 💀 Scheletro cinematografico (`skeleton_cinema` · famiglia skeleton)

*Ossa avorio, occhioni cartoon, mondi fotorealistici.*

**Quando:** Il default della famiglia: scenari d'epoca o trasformazioni («e se lo usassi per 30 giorni?»). Il look provato dagli Shorts virali.

Serve un avatar: no

Blocco immagine:

```
A full anatomical skeleton with natural adult human proportions, tall and lanky, smooth ivory-cream bones with realistic bone detail (NOT toy-smooth, NOT chibi, NOT scary), and large expressive cartoon eyes with white sclera and dark pupils set in the eye sockets, giving an emotive, lovable face. No clothing. Same character in every beat. Cinematic 3D animated render, photoreal environment, warm color grade, soft volumetric light with drifting steam and atmosphere, shallow depth of field.
```

Blocco video:

```
Cinematic 3D animation, the skeleton acts out the beat with expressive body language, one camera move per beat. Silent clip: the narration is laid over in the edit.
```

**Anti-deriva:** Ivory-cream bones with realistic detail — never toy-smooth, never chibi, never scary. The cartoon eyes with white sclera and dark pupils are what make it lovable: they ride in every prompt.

**Camera:** Vary the shot along the arc: wide establishing shot → medium shot → two-shot with a human reacting → close-up on the product → final triumph. Reacting bystanders amplify the arc.

| movimento | come | resa |
|---|---|---|
| Vive la scena del gradino | the skeleton performs the beat's action, one clear gesture, reacting extras behind | buona |
| Comparse che reagiscono | bystanders turn their heads and react to the skeleton | buona |
| Trionfo finale | the skeleton sits crowned, admirers around, slow push-in | buona |

| sintomo | rimedio |
|---|---|
| Diventa carino/chibi senza chiederlo | «NOT toy-smooth, NOT chibi» sta nel blocco per questo. Il mascotte tenero è un'altra corsia, si sceglie apposta. |
| Fa paura | Gli occhioni cartoon con sclera bianca sono la riga portante: senza, è un memento mori. |

### 🎩 Scheletro vestito (`skeleton_vestito` · famiglia skeleton)

*Lo stesso scheletro, guardaroba a tema completo.*

**Quando:** Prodotti indossabili, moda, lifestyle, identità: il vestito È il messaggio.

Serve un avatar: no

Blocco immagine:

```
The same friendly skeleton (ivory bones, large expressive cartoon eyes with white sclera and dark pupils) wearing a complete themed wardrobe; skull, hands and any exposed bones still visible. Same character in every beat. Cinematic 3D animated render, photoreal environment, warm color grade, soft volumetric light, shallow depth of field.
```

Blocco video:

```
Cinematic 3D animation, the dressed skeleton acts out the beat, one camera move per beat. Silent clip: the narration is laid over in the edit.
```

**Anti-deriva:** Il guardaroba si dichiara per esteso nel blocco (es. «tailored suit / cowboy attire / varsity jacket and cap») e NON cambia fra i beat: è parte del character sheet.

**Camera:** Vary the shot along the arc as in a cinematic sequence, with bystanders reacting.

| movimento | come | resa |
|---|---|---|
| Vive la scena vestito a tema | the dressed skeleton performs the beat's action | buona |

| sintomo | rimedio |
|---|---|
| Il vestito cambia fra i beat | Il guardaroba sta nel character sheet, per esteso, identico in ogni prompt. |

### 🍬 Mascotte tenera (`skeleton_mascotte` · famiglia skeleton)

*Chibi, testona tonda, finitura da giocattolo.*

**Quando:** SOLO brand volutamente giocosi e leggeri. Mai come ripiego: si sceglie apposta.

Serve un avatar: no

Blocco immagine:

```
A cute chibi cartoon skeleton with an oversized round skull, big adorable eyes, a small rounded body, and smooth toy-like bones; bright, friendly, non-scary. Same character in every beat. Playful Pixar-style 3D animated render, simple clean pastel background, soft even studio lighting, glossy finish.
```

Blocco video:

```
Playful 3D animation, bouncy simple movement, one gesture per beat. Silent clip: the narration is laid over in the edit.
```

**Anti-deriva:** Toy-like e lucido È il punto qui — l'unica corsia della famiglia dove «smooth» e «glossy» sono giusti.

**Camera:** Simple pastel backdrop, flat even studio light: the mascot fills the frame and is the only focus.

| movimento | come | resa |
|---|---|---|
| Saltella e gesticola | the chibi skeleton bounces and gestures playfully | buona |

| sintomo | rimedio |
|---|---|
| È stata scelta come default | Questa corsia è per brand giocosi DI PROPOSITO. Per tutto il resto: Scheletro cinematografico. |

### 🧑‍🎨 3D educativo (Zack D) (`cartoon3d` · famiglia spiegazione)

*Personaggi 3D da corto animato che spiegano.*

**Quando:** Spiegazioni virali: il problema raccontato come una storia animata da 30 secondi.

Serve un avatar: sì

Blocco immagine:

```
Pixar-like 3D animated short style: characters with slightly caricatured proportions, expressive eyes, warm cinematic lighting, or a glowing blue grid background for explanation beats.
```

Blocco video:

```
Fluid 3D animation like an animated short, exaggerated expressions, camera following the action.
```

**Anti-deriva:** Rendered 3D animation with subsurface-scattered skin, soft shadows and depth of field — a frame from an animated feature, not a game engine screenshot and not a plastic toy render.

**Camera:** Full framing on the character, camera at the character's eye level. On explanation beats, a blue grid background with the object centered.

| movimento | come | resa |
|---|---|---|
| Espressione che cambia sulla battuta | the character's expression shifts with the line, eyebrows and mouth leading | buona |
| Camera che segue l'azione | the camera follows the character's movement, keeping them centered | buona |
| Oggetto che ruota sul fondo a griglia | the object rotates slowly on the blue grid background | buona |

| sintomo | rimedio |
|---|---|
| Sembra un rendering di plastica | Aggiungi «subsurface-scattered skin, soft shadows, depth of field» e togli ogni parola tipo «3D render» o «CGI». |
| Il personaggio cambia faccia fra le scene | Questo formato vive su un avatar: allega le sue foto di riferimento e ripeti la descrizione in ogni prompt. |

### ✏️ 2D animato (`animation2d` · famiglia spiegazione)

*Cartoon illustrato con nomi e frecce.*

**Quando:** Storie con protagonista nominato ("Paolo russa da 10 anni…") e frecce rosse.

Serve un avatar: no

Blocco immagine:

```
Clean 2D cartoon illustration: soft lines, pastel colors, expressive character in the center, optional hand-drawn red arrow pointing at the subject.
```

Blocco video:

```
Limited 2D animation: the character moves through key poses, background almost still.
```

**Anti-deriva:** Flat 2D illustration with visible line work and paper-flat colour fills — no 3D shading, no gradients on the character, no photographic elements.

**Camera:** Flat 2D composition, stated explicitly: character centered, background held almost still.

| movimento | come | resa |
|---|---|---|
| Pose chiave, fondo fermo | limited animation: the character moves through key poses, the background holds almost still | buona |
| Freccia disegnata che compare | a hand-drawn red arrow draws itself in, pointing at the subject | media |

| sintomo | rimedio |
|---|---|
| Il fondo si anima e la scena diventa confusa | «the background holds almost still» va in ogni prompt: l'animazione limitata è il punto, non un limite. |
| Le scritte a schermo escono storpiate | Non chiedere testo dentro l'immagine. I nomi e le scritte si mettono in montaggio, dove sono leggibili e si correggono gratis. |

### 🔬 Meccanismo in CGI (`cgi_meccanismo` · famiglia spiegazione)

*La camera entra nel corpo: il problema invisibile si vede.*

**Quando:** Quando il problema è dentro e non si può filmare: intestino, articolazione, follicolo, cuoio capelluto, sottopelle. È la ripresa che nessun creator può girare, e regge da sola tutta la spiegazione del meccanismo.

Serve un avatar: no

Blocco immagine:

```
Hyperreal medical CGI cutaway: photoreal anatomical cross-section rendered like a broadcast science documentary, wet subsurface-scattered tissue with real translucency, volumetric light shafts through the interior, shallow macro depth of field, dark background falling off around a single lit structure.
```

Blocco video:

```
Slow continuous endoscopic camera travel through the interior, the tissue reacting as the camera passes. One clear structure in focus at a time. No cuts inside the shot, no strobing, no text overlays.
```

**Anti-deriva:** Photoreal 3D medical render with wet translucent tissue, subsurface scattering and real volumetric lighting — not a flat medical diagram, not a plastic anatomy model, not a cartoon.

**Camera:** The camera is INSIDE the body, endoscopic: it travels forward slowly along the structure at close range. State the structure it travels through. Never a full-body view from outside — that is a diagram, and a diagram does not hold anyone.

| movimento | come | resa |
|---|---|---|
| Viaggio endoscopico in avanti | slow forward endoscopic travel along the interior, tissue passing close to the lens | buona |
| Il danno che avanza | the damage spreads visibly across the tissue as the camera holds on it | buona |
| Il rimedio che si diffonde | a warm glow spreads through the tissue from one point outward, the inflamed red receding as it passes | buona |
| Sezione che si apre | the outer layer opens away like a cutaway, revealing the interior beneath | media |

| sintomo | rimedio |
|---|---|
| Esce un diagramma piatto invece di una ripresa | Dichiara che la camera è DENTRO e in movimento: «inside the [structure], endoscopic, travelling forward». Senza, il modello consegna un'illustrazione da libro di scuola. |
| Sembra un modellino di plastica | «wet, translucent, subsurface scattering, volumetric light» in ogni prompt, e togli qualunque parola tipo «diagram», «model» o «illustration». |
| Troppa roba nell'inquadratura e non si capisce niente | Una struttura illuminata per clip, il resto in caduta di luce. La profondità macro è ciò che dice a chi guarda dove guardare. |
| Il visivo promette più di quanto il copy possa dire | È il verso giusto: la metafora porta il dramma, il copy resta sobrio. Il contrario — copy che esagera su un visivo tiepido — è quello che fa cadere l'ad. |

### 🖍 Lavagnetta (`lavagna` · famiglia spiegazione)

*Una mano scrive i numeri mentre la voce spiega.*

**Quando:** Spiegazioni con numeri e confronti («perdi 20 clienti al giorno»): la mano che scrive tiene l'occhio, il testo in scena è la prova. La voce è fuoricampo: audio «muta» sulle clip, la narrante fa il resto. Il testo da scrivere si detta nella regia, fra virgolette.

Serve un avatar: no · testo in scena

Blocco immagine:

```
Whiteboard explainer shot: a real hand holding a marker writes on a clean white board, camera straight on the board, bright even office light, shallow depth on the hand. The board shows ONLY the words and simple diagrams (arrows, circles, underlines) explicitly quoted in the direction, in clear handwritten marker lettering, spelled exactly character by character.
```

Blocco video:

```
The hand writes and underlines on the whiteboard in real time, in sync with the narration rhythm. Camera locked on the board, no camera movement. Only the quoted words appear, written progressively, letter by letter, in the same handwriting throughout.
```

**Anti-deriva:** Real marker on a real whiteboard, photographed: slight marker sheen, faint smudges, natural hand shadow. The handwriting stays the SAME hand and style in every scene. No printed fonts, no digital overlays.

**Camera:** Camera straight on the whiteboard, locked; the board fills the frame, the hand enters from the side. Never show faces.

| movimento | come | resa |
|---|---|---|
| Scrittura in tempo reale | the hand writes the quoted words progressively, letter by letter | buona |
| Sottolineatura o cerchio sul beat | the hand underlines or circles the key word as the narration hits it | buona |
| Cancellare e riscrivere | the hand wipes one word and writes the correction | media |

| sintomo | rimedio |
|---|---|
| Il testo esce storpiato o inventato | Si scrive SOLO ciò che la regia detta fra virgolette («the board reads: "…"»), lettera per lettera. Frasi corte: 3–5 parole per scena, i paragrafi non li regge nessun modello. |
| La calligrafia cambia fra le scene | «the same handwriting throughout» in ogni prompt, e ogni scena parte dal frame precedente della lavagna quando la scrittura si accumula. |
| Compare un volto o una persona intera | «camera locked on the board, never show faces»: la mano basta, il volto ruba l'attenzione al numero. |
| La clip parla con una bocca che non c'è | Audio «muta»: la voce è fuoricampo (narrante del progetto), la mano scrive a ritmo. Niente lip-sync in questo formato. |

### 🗣 Oggetto parlante (`talking_object`)

*Il prodotto ha una bocca e ti parla.*

**Quando:** Rottura del pattern: il prodotto stesso che si presenta. Struttura di script provata: «Io sono X. Faccio Y. Quindi a te succede Z» — in catalogo come flow `io_sono_x`. L'audio giusto è il dialogo NATIVO del modello video: InfiniTalk e il lip-sync Kling animano volti umani, non oggetti.

Serve un avatar: no · il volto è il prodotto

Blocco immagine:

```
The product anthropomorphized with a realistic expressive mouth, in a real scene (nightstand, bathroom), natural light, photorealistic rendering faithful to the real product.
```

Blocco video:

```
The object speaks with lip-synced mouth, small 'body' movements, fixed camera.
```

**Anti-deriva:** The product stays exactly the real product — same shape, same colour, same proportions. Only a mouth is added, cut into its surface, made of the same material. No eyes, no arms, no face: a mouth and nothing else.

**Camera:** Static camera, close on the object, level with its mouth. The camera never moves.

| movimento | come | resa |
|---|---|---|
| Parla in lip-sync | the mouth moves in accurate lip-sync with the line, the rest of the object still | buona |
| Piccolo dondolio del corpo | the object tilts and rocks slightly as it speaks, staying in place | media |
| Salto o camminata | the object hops across the surface | scarsa |

| sintomo | rimedio |
|---|---|
| Spuntano occhi, braccia, una faccia intera | «a mouth and nothing else, no eyes, no arms» va ripetuto in ogni prompt: il modello per difetto antropomorfizza tutto. |
| Il prodotto non è più il tuo | Allega sempre la foto reale come riferimento e scrivi «faithful to the reference product». |
| La bocca è appiccicata sopra | «the mouth is cut into its surface, made of the same material». |
| Il beat è statico: personaggio fermo che parla | Regola dei tre livelli (Starpop): in ogni beat almeno DUE fra camera che si muove, personaggio che agisce, ambiente che reagisce. Un personaggio fermo in un ambiente fermo è aria morta. |
| Il personaggio deriva fra i beat | Prima si genera la TAVOLA del personaggio (da solo, posa neutra, fondo neutro), poi ogni beat parte da quella tavola riallegata e ridescritta. Mai generare i beat da zero: la deriva si accumula. |
| La scena non c'entra con la battuta | Il visivo è la PROVA della riga: «sigillo i buchi» → le mani premute sulla parete e le crepe che si chiudono. Test: il messaggio si capisce a volume zero. |

**Motori consigliati:** immagine `—`, video `google/veo3-fast`

### 🏺 Claymation goffa (`claymation` · famiglia clay)

*Occhioni finti, geometrie storte, impronte ovunque.*

**Quando:** Brand giocosi, beat comici, hook ad alta energia. Si ferma il pollice.

Serve un avatar: no

Blocco immagine:

```
Goofy claymation scene - everything sculpted from plasticine with visible fingerprints and thumb smudges, wonky handmade geometry where nothing is perfectly straight, saturated teal and terracotta palette, the scene filling the entire frame with the camera inside the clay world.
```

Blocco video:

```
Handmade stop-motion claymation throughout — matte plasticine, visible fingerprints and tool marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.
```

**Anti-deriva:** Everything in frame is real modeling clay, photographed - visible fingerprints and tool marks, real cast shadows, soft studio lighting, the clay scene filling the entire frame.

**Camera:** The camera sits INSIDE the miniature set, close to the subject, with the angle explicitly stated. Macro lens and shallow depth of field welcome — they read as a stop-motion set. Never show the edges of the set, the table it stands on, or empty dead space around the world.

| movimento | come | resa |
|---|---|---|
| Un gesto per clip | one motion action per clip: the character raises one arm / turns to camera, 12fps judder | buona |
| Macro sulle impronte | macro texture close-up, fingerprints and tool marks filling the frame | buona |
| Mano vera che entra nel set | a real hand enters the miniature set mid-shot (hand-of-god) | media |
| Occhioni in primissimo piano | googly-eye extreme close-up | buona |

| sintomo | rimedio |
|---|---|
| Scivola nel render CGI liscio | MAI scrivere «smooth/polished/glossy». Blocco di fisicità verbatim, e rigenera su Nano Banana 2 prima di riscrivere il prompt: di solito è varianza, non prompt. |
| Il personaggio cambia design fra le generazioni | Il linguaggio di design viaggia in OGNI prompt: «oversized head, huge round googly cartoon eyes - white sclera, small dark pupils, thick sculpted lids - bold sculpted eyebrows, round blush-pink clay cheeks, hand-sculpted clay hair, neatly shaped with a few playful strands out of place». |
| I capelli impazziscono | «neatly shaped with a few playful strands out of place» — mai «sticking out in every direction». |
| Vetro o liquidi escono realistici | «sculpted as a professional clay imitation of [an amber glass dropper bottle / pouring water]». |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🫧 Clay pulita (`clay_pulita` · famiglia clay)

*Forme tonde opache, occhi a puntino, composizioni ordinate.*

**Quando:** Brand minimali, spiegazioni calme, beat dove il prodotto deve essere più dettagliato del mondo.

Serve un avatar: no

Blocco immagine:

```
Polished claymation scene - everything sculpted from smooth matte modeling clay, clean rounded forms with soft even surfaces and subtle tool marks, gently exaggerated cartoon proportions, refined handcrafted stop-motion feel, the scene filling the entire frame with the camera inside the clay world.
```

Blocco video:

```
Handmade stop-motion claymation throughout — matte modeling clay, subtle tool marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.
```

**Anti-deriva:** Everything in frame is real matte modeling clay, photographed - subtle tool marks, real cast shadows, soft studio lighting, the clay scene filling the entire frame.

**Camera:** The camera sits INSIDE the clay set, close enough that the subject fills the frame — never show the set edges, the table, or empty dead space around the world. Tidy, ordered compositions; the product may be the most detailed object in frame.

| movimento | come | resa |
|---|---|---|
| Un gesto per clip | one simple motion, 12fps stepped cadence | buona |
| Trasformazione morbida | the clay shape reshapes gently into the next form | buona |

| sintomo | rimedio |
|---|---|
| Scivola nel CGI | Niente «smooth/polished» nel senso lucido: il liscio qui è OPACO («smooth matte»). Fisicità verbatim. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🧵 Puppet di stop-motion (`clay_puppet` · famiglia clay)

*Clay + materiali veri: capelli di filo, stoffa, occhiali di fil di ferro.*

**Quando:** Ads narrative, toni cinematografici o più scuri, sensazione premium da film.

Serve un avatar: no

Blocco immagine:

```
Stop-motion clay puppet scene - clay characters detailed with tiny craft materials: thread-wrapped hair, fabric details, wire accents, on a fully sculpted clay set, cinematic stop-motion film lighting with gentle shadows, the scene filling the entire frame with the camera inside the puppet world.
```

Blocco video:

```
Handmade stop-motion claymation throughout — matte plasticine with tiny craft materials, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.
```

**Anti-deriva:** Everything in frame is real modeling clay and real craft materials, photographed - visible thread, fabric weave and wire, real cast shadows, cinematic film lighting, the scene filling the entire frame.

**Camera:** Film lighting: deep teal shadows, warm amber practical lights. Cinematic palette, never bright or glossy.

| movimento | come | resa |
|---|---|---|
| Gesto del puppet | the puppet performs one deliberate gesture, stepped cadence | buona |
| Camera che scivola sul set | slow cinematic dolly across the sculpted set | buona |

| sintomo | rimedio |
|---|---|
| I materiali veri spariscono | Nomina filo, stoffa e fil di ferro anche nelle righe d'azione del prompt video, non solo nel blocco. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 💎 Plasticine da studio (`clay_premium` · famiglia clay)

*Artigianato raffinato, macro, iridi colorate. La corsia sofisticata.*

**Quando:** Brand premium, beat hero del prodotto. Il default elegante della famiglia.

Serve un avatar: no

Blocco immagine:

```
Premium studio claymation scene - everything sculpted from matte plasticine with refined intentional craftsmanship: subtle tool marks, controlled texture, soft rounded geometry, slight subsurface warmth, macro lens feel with shallow depth of field, soft diffused studio lighting with a gentle rim glow, the scene filling the entire frame with the camera inside the miniature clay world.
```

Blocco video:

```
Handmade stop-motion claymation throughout — professionally sculpted matte plasticine, refined sculpting marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.
```

**Anti-deriva:** Everything in frame is professionally sculpted matte plasticine, photographed - refined sculpting marks, real cast shadows, soft diffused studio lighting, the clay scene filling the entire frame.

**Camera:** Macro with shallow depth of field is the native look (tabletop tilt-shift). Rich harmonious palette: sage, cream, terracotta.

| movimento | come | resa |
|---|---|---|
| Tilt-shift sul prodotto | tilt-shift tabletop look, shallow depth of field on the product | buona |
| Push-in da medio a macro | slow push-in from mid shot to a macro on the product | buona |

| sintomo | rimedio |
|---|---|
| I volti collassano a occhi-puntino | «bright friendly eyes with white sclera and colored clay irises» — la riga delle iridi è portante, senza si perde la corsia. |
| Compaiono impronte disordinate | Questa corsia vuole «refined sculpting marks», mai fingerprints: è artigianato intenzionale, non pasticciato. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🧶 Feltro e lana (`feltro` · famiglia artigianale)

*Personaggi infeltriti a mano, lana cotta, punto visibile.*

**Quando:** Tono dolce e rassicurante: sonno, notte, famiglia, cura. Dove la plastilina è comica, la lana è tenera.

Serve un avatar: no

Blocco immagine:

```
Needle-felted wool world — characters and objects felted from carded wool with visible fibre texture and stitch lines, slightly fuzzy silhouettes catching the light, knitted and woven fabric surfaces, a soft miniature set, warm lamp light, shallow depth of field, the scene filling the entire frame with the camera inside the felted world.
```

Blocco video:

```
Stop-motion cadence, 12 fps judder, no motion blur. Soft squashy movement: the wool compresses where it touches and springs back.
```

**Anti-deriva:** Everything in frame is real felted wool and fabric, photographed — visible individual fibres, fuzzy backlit edges, stitch and seam lines, real cast shadows, the felted scene filling the entire frame.

**Camera:** Camera inside the scene, level with the wool character. Side light or backlight: rim-lit fibers on the edges must read as real wool, not 3D plush.

| movimento | come | resa |
|---|---|---|
| Personaggio che si muove morbido | the felted character moves in stepped stop-motion, the wool compressing where it touches the surface | buona |
| Coperta o tessuto che si stende | the knitted fabric unfolds and settles, fibres catching the light | buona |
| Espressione facciale | the felted face changes expression | scarsa |

| sintomo | rimedio |
|---|---|
| Esce un peluche 3D lucido | «real felted wool, visible individual fibres, fuzzy backlit edges» e togli ogni «plush», «toy», «render». |
| I volti di lana escono deformati | Questo stile non regge le espressioni: tieni i volti semplici e affida l'emozione alla posa e alla voce. |

### 🏘 Miniatura tilt-shift (`miniatura` · famiglia artigianale)

*Il mondo vero, ma in scala di plastico.*

**Quando:** Metafore su larga scala: la notte di un quartiere intero, il viaggio del prodotto, il «prima e dopo» di una città che dorme.

Serve un avatar: no

Blocco immagine:

```
Miniature model world shot with a tilt-shift lens — a real environment built as a hand-made scale model, extremely shallow band of focus with the top and bottom of the frame falling off into blur, saturated colours, hard directional light like a photographed diorama, the model filling the entire frame.
```

Blocco video:

```
Slight time-lapse cadence on the moving elements, the camera itself moving slowly and steadily. The shallow focus band stays fixed while things move through it.
```

**Anti-deriva:** A real physical scale model, photographed — visible model-making materials, painted surfaces, tiny hand-placed details, the shallow tilt-shift focus band selling the miniature scale.

**Camera:** High diagonal angle, looking down as onto a scale model. Keep the elevated angle — at human eye level the miniature effect disappears.

| movimento | come | resa |
|---|---|---|
| Elementi che scorrono in time-lapse | the miniature vehicles and figures move in slight time-lapse, the focus band holding still | buona |
| Camera che scivola sul plastico | slow steady camera glide across the model | buona |

| sintomo | rimedio |
|---|---|
| Sembra una foto vera sfocata, non una miniatura | Dichiara l'angolo dall'alto e i materiali del modellino: senza quelli il tilt-shift è solo sfocatura. |

### 🌀 Anime (`anime` · famiglia animazione)

*Energia alta, tagli secchi, pubblico giovane.*

**Quando:** Pubblico under 30 e beat ad alta intensità: la reazione esagerata, il momento di svolta, la sfida. Regge male le spiegazioni lente — per quelle serve un altro stile.

Serve un avatar: no

Blocco immagine:

```
Anime cel-animation frame: hand-inked line work with flat cel shading and hard-edged shadows, saturated palette, dramatic sky or speed-line background, expressive oversized eyes with a single bright highlight, subject filling the frame from a low dramatic angle.
```

Blocco video:

```
Anime motion: limited frame-rate animation with held key poses and sudden snaps between them, speed lines and impact frames on the accents, the background sliding while the subject holds. Hard cuts, never dissolves.
```

**Anti-deriva:** Traditional 2D anime cel animation with visible ink lines and flat cel shading — not 3D, not a digital painting with soft airbrushed gradients, not a Western cartoon.

**Camera:** Low dramatic angle on the subject, or a hard profile. State the angle: this style dies in a neutral front-on medium shot, which is exactly what the model defaults to.

| movimento | come | resa |
|---|---|---|
| Snap fra due pose | the subject holds a key pose, then snaps hard into the next one with a single impact frame between | buona |
| Linee di velocità | radial speed lines burst behind the subject on the accent | buona |
| Fondo che scorre, soggetto fermo | the background pans fast while the subject holds still in frame | buona |
| Zoom secco sull'occhio | hard cut into an extreme close-up of one eye, the highlight flaring | media |

| sintomo | rimedio |
|---|---|
| Esce un disegno digitale morbido, non anime | «hand-inked line work, flat cel shading, hard-edged shadows» verbatim, e nessuna parola tipo «painterly», «soft» o «gradient». |
| Il personaggio cambia faccia fra le clip | Questo stile non vive su foto: l'identità è un blocco di testo. Due o tre dettagli fisici scritti una volta, ricopiati parola per parola in ogni prompt — mai riscritti con altre parole. |
| Il movimento è fluido e sembra un 3D | «limited frame-rate, held key poses, sudden snaps»: l'animazione a scatti è il linguaggio, non un limite del modello. |

### 📺 Cartone anni '50 (`cartoon_retro` · famiglia animazione)

*Nostalgia stampata: il pubblico sopra i 45 si ferma.*

**Quando:** Pubblico maturo: la nostalgia è il gancio prima ancora del messaggio. Ottimo su prodotti che vogliono sembrare «di una volta» — e sui beat in cui il cattivo deve risultare simpatico invece di spaventoso.

Serve un avatar: no

Blocco immagine:

```
1950s rubber-hose cartoon frame: thick uneven ink outlines, limited flat palette of cream, mustard, brick red and teal, halftone dot texture and visible film grain over the whole image, characters with round pie-cut eyes and bendy limbs, simple painted background.
```

Blocco video:

```
Vintage cartoon motion: bouncy rubber-hose limbs, squash and stretch on every accent, the whole frame breathing slightly as if printed on film. Frame jitter and dust specks welcome. Hard cuts.
```

**Anti-deriva:** Hand-drawn vintage animation photographed off film — thick ink lines, halftone print texture, grain and slight frame jitter. Not a modern flat vector cartoon, not 3D, not clean digital line art.

**Camera:** Flat theatrical staging: the camera sits square on the scene like a stage, subject centred, painted background behind. Depth comes from the drawing, never from a lens — a shallow depth of field breaks the whole illusion.

| movimento | come | resa |
|---|---|---|
| Squash and stretch sull'accento | the character squashes and stretches on the accent, limbs bending like rubber hose | buona |
| Ciclo di camminata laterale | side-on bouncy walk cycle across the flat painted background | buona |
| Pellicola che salta | slight frame jitter and dust specks, as if projected from old film | media |

| sintomo | rimedio |
|---|---|
| Esce un cartone moderno pulito | La texture è tutto: «halftone dot texture, film grain, thick uneven ink outlines». Senza quelle tre, il modello consegna vettoriale piatto. |
| La palette è troppo accesa | Nomina i colori uno per uno («cream, mustard, brick red, teal»): «retro palette» non basta, il modello la interpreta come saturata. |

### 🔠 Tipografia cinetica (`tipografia`)

*Nessun volto, nessun attore: parlano le parole.*

**Quando:** Il formato più economico e il più veloce da iterare: si testa l'angolo prima di pagare le clip. Ottimo su statistiche, obiezioni, confronti.

Serve un avatar: no

Blocco immagine:

```
Bold kinetic typography frame: a few large words filling the frame on a flat saturated background or a single macro product detail, heavy sans-serif type, strong colour contrast, one idea per frame.
```

Blocco video:

```
The words snap in on the beat of the voiceover — no easing, hard cuts between statements. Background almost still.
```

**Anti-deriva:** Flat graphic design, not a photograph of a screen — solid colour fields, crisp type edges, no texture, no lighting.

**Camera:** No camera: this is graphic design. One single idea per frame.

| movimento | come | resa |
|---|---|---|
| Parole che entrano a scatto sul beat | the words snap in on the beat, no easing | buona |

| sintomo | rimedio |
|---|---|
| Il testo esce con lettere storpiate | È il difetto strutturale del formato: **non generare il testo col modello**. Genera il fondo e metti le parole in montaggio, dove sono leggibili e si correggono gratis. Il pacchetto Remotion le anima già sui tempi della voce. |

### 🫧 ASMR macro (`asmr`)

*Dettaglio ravvicinatissimo, niente parlato, tutto suono.*

**Quando:** Hook puro: i primi tre secondi di un'ad che deve fermare il pollice. Non regge da sola un'ad intera — apre e passa la palla.

Serve un avatar: no

Blocco immagine:

```
Extreme macro product shot: the surface filling the entire frame, razor-thin depth of field, soft directional light raking across the texture, tiny particles and moisture catching the light, photoreal.
```

Blocco video:

```
Extremely slow macro move across the surface, one continuous shot, no cuts. No speech: the sound is the material itself.
```

**Anti-deriva:** Photoreal macro photography — real surface texture, real specular highlights, razor-thin focus. Not a 3D product render.

**Camera:** Macro lens a few centimeters from the subject, one single slow camera move per clip, no cuts.

| movimento | come | resa |
|---|---|---|
| Scorrimento lentissimo sulla superficie | extremely slow macro glide across the surface, one continuous shot | buona |
| Mani che toccano il prodotto | hands enter frame and slowly handle the product | media |

| sintomo | rimedio |
|---|---|
| Sembra un render pubblicitario | «photoreal macro photography, real specular highlights» e togli ogni «product render» o «studio 3D». |
| Il video ha musica generica e perde l'effetto | L'ASMR vive sull'audio del materiale. La clip nasce muta: il suono si mette in montaggio. |

### 🎬 VSL b-roll (`vsl`)

*Sequenze metaforiche + product shot, voce narrante.*

**Quando:** Il video di vendita lungo: metafore visive (coltello nel riso), dettagli macro, niente volto fisso.

Serve un avatar: no

Blocco immagine:

```
High-contrast advertising still life: metaphorical object on a solid colored background, or a photorealistic macro detail of the problem/product, hard studio light.
```

Blocco video:

```
Advertising b-roll: slow camera moves on the subject, hard cuts, no on-screen speech (voiceover only).
```

**Anti-deriva:** Photographed objects under hard studio light — real specular highlights, real shadows with defined edges, tangible surfaces. Not a 3D product render, not a composite.

**Camera:** One slow camera move per clip. No talking faces on screen: all speech lives in the voiceover.

| movimento | come | resa |
|---|---|---|
| Spinta lenta sull'oggetto | slow push-in on the object, everything else still | buona |
| Carrello laterale | slow lateral dolly across the subject | buona |
| Il gesto metaforico | the action happens once, slowly, centred in frame | media |

| sintomo | rimedio |
|---|---|
| Compare qualcuno che parla e rompe la voce fuori campo | «no on-screen speech, nobody speaks to camera» in ogni prompt video di questo stile. |
| La metafora non si legge | Una metafora per clip, al centro, su fondo tinta unita. Due idee nello stesso fotogramma non si leggono a scorrimento. |

### 🎵 Jingle cantato (`singing`)

*Il messaggio diventa una canzone.*

**Quando:** Micro-videoclip: la canzone È la spina — detta ritmo, mood e arco, e i visivi ci salgono sopra. Mix provato: 1-2 beat in lip-sync sul palco + il resto B-roll muto tagliato sulla musica. La traccia va prodotta a parte (es. Suno, modalità custom con il testo esatto) e si genera INTERA, una volta.

Serve un avatar: sì

Blocco immagine:

```
Music-video scene: the character sings to camera, soft colored lights, a home environment transfigured into a concert.
```

Blocco video:

```
The character sings on beat, camera moving with the rhythm, music-video energy.
```

**Anti-deriva:** A real home transfigured by coloured practical lights — real light spill on the walls, real shadows, phone-camera grain. A music video shot at home, not a stage set.

**Camera:** Frontal, waist-up, the camera moves with the rhythm; cuts land on the beat, never mid-sentence.

| movimento | come | resa |
|---|---|---|
| Canta a tempo | the character sings on beat with accurate lip-sync, camera drifting with the rhythm | media |

| sintomo | rimedio |
|---|---|
| Il lip-sync non tiene il canto | Il canto è più difficile del parlato: tieni le clip corte (5-8s) e ripeti la frase due volte nel prompt, istruzione e script. |
| La musica non combacia col video | Produci PRIMA la traccia, poi genera le clip sulla sua durata. Al contrario si rigenera tutto. |
| Sembra un jingle, non una canzone | Versi veri, ritornello vero, rime vere — mai «compra compra». Il testo canta l'ANGOLO (il risultato del cliente), non il nome del brand. Hook nei primi 5 secondi. Righe corte e cantabili: 4-8 sillabe. |
| Genere sbagliato per il pubblico | Mappa Starpop: mamme→pop/acustico leggero · GenZ donna→pop/hyperpop/R&B · GenZ uomo→hip-hop/trap/EDM · fitness→hip-hop/EDM · beauty→pop/R&B · luxury→ambient/jazz moderno · pet→folk/indie pop · wellness→ambient/acustico soft. |
| La descrizione stile confonde il modello musicale | Sotto le 25 parole: genere, voce, tempo/BPM, mood, produzione. MAI nomi di artisti: i modelli li rifiutano — descrivi il suono. |

### 📄 Carta a strati (`paper_layered` · famiglia paper)

*Cartoncino impilato con spessore visibile.*

**Quando:** La resa più sofisticata della famiglia: product shot, regalo, premium, spinte in profondità fra i piani.

Serve un avatar: no

Blocco immagine:

```
Layered papercraft world — everything built from stacked cardstock with visible paper thickness, deep layered depth between foreground, midground and background paper planes, layered cast shadows, paper quilling details, the camera inside the scene and the paper world extending past every edge of the frame.
```

Blocco video:

```
Subtle stepped motion, planar movement only: elements slide and pivot as flat planes, slow parallax push through the layered paper planes. No motion blur.
```

**Anti-deriva:** Everything in frame is real physical paper, photographed — visible paper grain and fibers, cut edges showing paper thickness, real cast shadows, soft studio lighting, the paper scene filling the entire frame.

**Camera:** State where the camera sits INSIDE the world: eye level with the paper character, worm's-eye up at the cardstock shapes, or overhead onto the paper street.

| movimento | come | resa |
|---|---|---|
| Spinta in parallasse fra i piani | slow push-in through the layered paper planes, parallax between foreground and background | buona |
| Elemento che scorre o ruota | the paper element slides across the frame, pivots at one corner | buona |
| Elemento che entra con la sua ombra | a paper element pops into frame with its shadow | media |

| sintomo | rimedio |
|---|---|
| Esce un vettoriale piatto e digitale | Rimetti il blocco di fisicità parola per parola e aggiungi «everything in frame is real photographed paper». |
| Si vede l'oggetto artigianale da fuori: una scatola, un tavolo, una tavoletta | Togli «diorama», «shadow box», «tabletop», «model». Aggiungi «the paper scene fills the entire frame, the camera is inside the scene» e dichiara un angolo interno. |
| Volti o etichette sfocati | Scrivi «papercraft», mai «paper cut», e allega il riferimento del prodotto o del personaggio. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### ✂️ Ritaglio piatto (`paper_cutout` · famiglia paper)

*Cartoncino piatto, pupazzi snodati.*

**Quando:** Comicità, sketch, tono ironico, fascino low-fi.

Serve un avatar: no

Blocco immagine:

```
Flat construction-paper cutout scene — simple layered flat card shapes, snipped edges, visible paper grain, jointed paper puppet characters, soft drop shadows between the layers, bold flat colors, the scene filling the entire frame with the camera inside the paper world.
```

Blocco video:

```
Stop-motion cadence, 12 fps judder, slight frame-to-frame jitter, no motion blur. Jointed paper puppets pivot at the joints; one simple gesture per shot.
```

**Anti-deriva:** Everything in frame is real physical paper, photographed — visible paper grain and fibers, cut edges showing paper thickness, real cast shadows, soft studio lighting, the paper scene filling the entire frame.

**Camera:** State the camera angle from INSIDE the scene: at puppet eye level, from below, or from above.

| movimento | come | resa |
|---|---|---|
| Braccio snodato che si alza | jointed paper puppet raises one arm, pivoting at the shoulder | media |
| Elemento che scorre | the paper element slides across the frame | buona |

| sintomo | rimedio |
|---|---|
| Il movimento diventa fluido e la carta muore | Dichiara la cadenza: «12 fps judder, no motion blur», e tieni ogni movimento planare. |
| «Stop motion» da solo scivola nella plastilina | Accoppialo sempre a «paper»: «handmade paper stop-motion». |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🧻 Carta fatta a mano (`paper_stopmotion` · famiglia paper)

*Bordi strappati, colla a vista, imperfezione voluta.*

**Quando:** Calore artigianale e autenticità: la resa più efficace sui prodotti nel corto formato.

Serve un avatar: no

Blocco immagine:

```
Handmade paper stop-motion scene — torn paper edges, visible glue seams, construction-paper grain, hand-placed imperfection, soft practical lighting with visible falloff, the scene filling the entire frame.
```

Blocco video:

```
Stop-motion cadence, 12 fps judder, slight frame-to-frame jitter, no motion blur. Planar motion only.
```

**Anti-deriva:** Everything in frame is real physical paper, photographed — visible paper grain and fibers, torn edges showing paper thickness, real cast shadows, soft practical lighting, the paper scene filling the entire frame.

**Camera:** Camera inside the scene, with the angle explicitly stated in every prompt.

| movimento | come | resa |
|---|---|---|
| Pezzi che entrano ed escono | the paper pieces slide in and settle into place with their shadows | buona |

| sintomo | rimedio |
|---|---|
| Deriva nel digitale | Blocco di fisicità verbatim in testa al prompt. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🗞 Collage editoriale (`paper_collage` · famiglia paper)

*Ritagli fotografici, giornale, nastro adesivo.*

**Quando:** Argomentazioni, spiegazioni, storie con un protagonista umano. Il prodotto resta una foto ritagliata dentro il collage.

Serve un avatar: no

Blocco immagine:

```
Mixed-media paper collage world — the entire scene built from cutouts composed into one deep coherent scene: black-and-white photographic cutout faces on hand-drawn paper bodies, clothing collaged from colorful patterned paper, structures built from cardboard and newspaper fragments, vintage magazine clippings, washi tape strips and vintage stamps tucked through the scene, hand-drawn ink details over the paper, rich saturated collage colors against newsprint neutrals, the camera inside the scene.
```

Blocco video:

```
Stop-motion cadence, 12 fps judder, no motion blur. Cutouts slide and pivot as flat planes.
```

**Anti-deriva:** Everything in frame is real physical paper, photographed — visible paper grain, scissor-cut edges showing thickness, real cast shadows, the collage scene filling the entire frame.

**Camera:** Camera inside the world. The background is scenery (sky, street, room), never a flat board with pieces glued on top.

| movimento | come | resa |
|---|---|---|
| Ritaglio che scorre sul fondo | the cutout slides across the collaged background | buona |

| sintomo | rimedio |
|---|---|
| Sembra una tavola con pezzi incollati sopra, non una scena | Componi ogni elemento in un mondo unico e profondo: lo sfondo dev'essere scenario, non un pannello dietro. |
| L'etichetta del prodotto è sbagliata | Allega la foto del prodotto e descrivila come ritaglio fotografico: nel collage il prodotto resta fotografico. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

### 🕊 Origami (`paper_origami` · famiglia paper)

*Tutto piegato, pieghe nette, pastelli.*

**Quando:** Toni calmi e premium, eleganza, trasformazione: l'apertura a pop-up è di casa qui.

Serve un avatar: no

Blocco immagine:

```
Origami world scene — everything folded from paper with clean geometric creases: delicate origami figures, crisp angular folds on every object, pleated paper details, soft pastel-colored papers, soft diffused lighting casting gentle shadows that reveal the dimensional paper folds, the handcrafted feel of a stop-motion paper world, the scene filling the entire frame with the camera inside the paper world.
```

Blocco video:

```
Subtle stepped motion, no motion blur. Folds open and close; forms unfold into the next shape.
```

**Anti-deriva:** Everything in frame is real physical folded paper, photographed — crisp crease lines, folded edges showing paper thickness, real cast shadows, soft diffused lighting, the scene filling the entire frame.

**Camera:** Camera inside the scene, with the angle stated.

| movimento | come | resa |
|---|---|---|
| Forma che si apre piegandosi | the folded form unfolds and rises like a pop-up spread | buona |

| sintomo | rimedio |
|---|---|
| Colori troppo saturi: l'origami perde le pieghe | Questa è l'unica corsia a pastello: superfici quiete, sono le ombre delle pieghe a reggere il fotogramma. |

**Motori consigliati:** immagine `nano-banana-2`, video `—`

## Gli stili degli inserti b-roll

### 🫁 Anatomia 3D (`anatomia_3d`)

**Quando:** Quando il problema è dentro il corpo e non si può filmare: vie aeree, articolazioni, intestino, follicoli.

```
Clean medical 3D animation insert: a stylised, semi-transparent anatomical render on a plain dark background. The camera is INSIDE or very close to the anatomy and moves slowly; the structures are simplified and colour-coded, not photorealistic gore. Soft rim light, shallow depth of field, one single mechanism clearly visible in the centre of frame.
```

**Mai:** No diagram, no arrows, no labels, no textbook cross-section pinned flat: the camera must be inside the body, moving.

### 🧸 3D animato (`cartoon_3d`)

**Quando:** Per spiegare un meccanismo con leggerezza: personaggi tondi, materiali morbidi, colori pieni.

```
Stylised 3D animated insert: rounded shapes, soft matte materials, warm cinematic lighting, shallow depth of field. One object or one simple action fills the frame, animated with slow deliberate motion. Family-friendly, high production value, no realistic skin texture.
```

**Mai:** No photoreal humans, no text on screen, no logos.

### 🔬 Macro reale (`macro_reale`)

**Quando:** Quando la prova è il prodotto stesso: tessuto, superficie, liquido, meccanismo.

```
Photorealistic macro insert: extreme close-up of the object, natural light, visible material texture, very shallow depth of field. Slow push-in or slow drift; a single detail in focus, everything else soft. Clean neutral background, no hands unless the action requires them.
```

**Mai:** No people talking, no text, no watermark.

### 🖥 Schermo e dati (`schermo`)

**Quando:** Per numeri, dashboard, chat, recensioni: quello che sta dentro un telefono o un monitor.

```
Screen-capture style insert: a clean interface shown on a device, slight perspective, subtle screen glow, no reflections on the glass. The relevant element is centred and readable at small size; motion is a slow scroll or a single tap.
```

**Mai:** No invented brand logos, no fake identifiable personal data.

### 🧪 Laboratorio (`laboratorio`)

**Quando:** Per la credibilità del metodo: strumenti, prove, misure, ingredienti che si combinano.

```
Clinical laboratory insert: clean bench, controlled cold light, glass and steel instruments, one precise action in frame. Slow steady camera on a tripod, high shutter clarity, sterile neutral palette.
```

**Mai:** No faces, no branded packaging, no text overlays.

### 🏠 Vita vera (`quotidiano`)

**Quando:** Per il prima/dopo e i momenti riconoscibili: la sveglia, il letto, lo specchio, l'auto.

```
Documentary-style insert of an everyday moment: handheld but stable, available light, real home or street setting. One recognisable action, framed medium-close, no eye contact with the camera.
```

**Mai:** No one speaking to camera, no captions.

## I vestiari

| id | nome | per chi | riga nel prompt |
|---|---|---|---|
| casual_pulito | Casual pulito | UGC e racconto: una persona come chi guarda. | plain crew-neck t-shirt in a solid muted colour (no logos, no prints), dark jeans; hair tidy but natural |
| smart_casual | Smart casual | Podcast e interviste: credibile senza giacca. | fitted knit sweater in a solid neutral tone over a plain shirt collar, dark chinos; no logos, no patterns |
| elegante | Elegante | Autorità, finanza, consulenza: chi sa quello che dice. | tailored dark blazer over a plain white shirt, no tie, minimal watch; clean lines, no visible brands |
| camice | Camice bianco | Dottore, farmacista, specialista: la prova indossata. | clean white lab coat over a plain shirt, name badge without readable text; neat professional look |
| sportivo | Sportivo | Fitness, integratori, energia. | fitted technical training top in a solid dark colour, athletic build visible, no logos |
| casa | A casa, comodo | Sonno, benessere, routine della sera. | soft oversized cotton sweatshirt in a light neutral tone, relaxed at-home look, bare face, no accessories |
| artigiano | Da lavoro / artigiano | Officina, cucina, laboratorio: le mani che fanno. | plain work apron over a solid dark t-shirt, sleeves rolled up, practical and slightly worn; no logos |
| creativo | Creativo urbano | Infobusiness, marketing, contenuti: giovane e sveglio. | plain black t-shirt, light overshirt open, simple silver chain; clean modern look, no logos, no prints |

## Le inquadrature di un luogo

Ogni inquadratura è un'immagine vuota di persone, pagata una volta e riusata in ogni ad girata lì. Le due camere del podcast rispettano la regola dei 180 gradi.

- **ospite** — {"id":"ospite","nome":"Camera di chi risponde","serve":"Da qui parte ogni clip dell'ospite. Il posto dove siede è sul terzo di destra e guarda a sinistra.","camera":"Camera positioned for the GUEST: looking towards the LEFT edge of the frame, where the other person sits off-camera; the EMPTY guest seat occupies the RIGHT third of the frame. The room is exactly as in the empty set reference, same orientation: what is on the left of the set stays on the left. Medium shot at seated eye level, the desk microphone on its stand in the foreground, the seat behind it is empty."}
- **conduce** — {"id":"conduce","nome":"Camera di chi conduce","serve":"Il controcampo: stessa stanza vista dall'altro lato, specchiata. Senza, i due guardano dalla stessa parte.","camera":"Camera positioned for the HOST: looking towards the RIGHT edge of the frame, where the other person sits off-camera; the EMPTY host seat occupies the LEFT third of the frame. This is the REVERSE angle of the same room: the set reference is seen from the opposite side, so its layout appears MIRRORED — what is on the left of the set reference now appears on the right, and vice versa. Same walls, same furniture, same lamps, same light. Medium shot at seated eye level, the desk microphone on its stand in the foreground, the seat behind it is empty."}
- **totale** — {"id":"totale","nome":"Totale","serve":"I due posti insieme, di lato: serve per l'apertura e per gli stacchi larghi.","camera":"Wide two-shot from the side, both seats visible and empty, the table between them, the whole set readable in one frame."}
- **dettaglio** — {"id":"dettaglio","nome":"Dettaglio","serve":"Il microfono, il tavolo, gli oggetti: la clip d'appoggio quando nessuno parla.","camera":"Close-up on the desk: the podcast microphone on its stand, a mug, headphones — shallow depth of field, no people."}

## I set podcast standard

### Libreria calda (`libreria_calda`)

*Legno, libri, lampade accese: il classico che non stanca.* — Salute, benessere, consulenza: tutto ciò che vuole fiducia.

```
Warm home-library podcast studio: floor-to-ceiling wooden bookshelves, a burnt-orange fabric sofa, a rust wool rug, two practical lamps with warm bulbs, a monstera in the corner, soft window light from camera left. Palette: walnut, terracotta, cream. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Loft industriale (`loft_industriale`)

*Mattoni, cemento, luce dura: energia.* — Business, fitness, infobusiness maschile.

```
Industrial loft studio: exposed red brick wall, polished concrete floor, black steel window frames with daylight, two leather armchairs, a raw wood table, an Edison bulb pendant. Palette: charcoal, brick, cognac leather. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Minimal bianco (`minimal_bianco`)

*Pareti chiare, niente rumore: si vede solo chi parla.* — Skincare, design, prodotti premium.

```
Minimal white studio: matte white walls, pale oak floor, two low cream armchairs, a single round marble side table, one large soft light source from camera left, a thin vertical plant. Palette: white, oak, sand. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Notturno al neon (`notturno_neon`)

*Buio, una linea di luce colorata: sembra un vero show.* — Pubblico giovane, gaming, crypto, musica.

```
Night podcast set: dark charcoal walls, a single horizontal magenta-to-blue LED strip behind the seats, black leather chairs, a black glass table with a small neon sign turned off, low-key lighting with a rim light. Palette: black, magenta, electric blue. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Clinico pulito (`clinico_pulito`)

*Bianco e azzurro, ordinato: la stanza di chi sa.* — Dispositivi medici, dentale, integratori.

```
Clean clinical consultation room used as a studio: pale blue-grey wall, white cabinets, a framed anatomical print, a white desk with two ergonomic chairs, cool daylight from a large window, a small plant. Palette: white, ice blue, light grey. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Cucina di casa (`cucina_di_casa`)

*Un tavolo, la luce del mattino: la chiacchiera vera.* — Food, famiglia, prodotti quotidiani.

```
Home kitchen at breakfast time: a wooden dining table with two chairs, white tiles, a coffee machine and fruit bowl in the background, morning sunlight through a side window, linen curtains. Palette: cream, wood, sage green. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Studio radio (`studio_radio`)

*Pannelli fonoassorbenti, cuffie, la sigla che parte.* — Chi vuole sembrare un programma vero.

```
Professional radio booth: dark acoustic foam panels on the walls, a curved desk with two broadcast microphones on desk stands, an ON AIR sign (unlit), a mixing console in the background, cool neutral studio lighting. Palette: graphite, red accent, silver. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Giardino d'inverno (`giardino_inverno`)

*Vetro, piante, luce diffusa: aria fresca.* — Wellness, natura, prodotti green.

```
Glass conservatory studio: large windows with diffused daylight, many green plants, two rattan armchairs with white cushions, a light wooden table, terracotta pots. Palette: green, rattan, white. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Salotto elegante (`salotto_elegante`)

*Velluto, ottone, una lampada d'arte: il lusso discreto.* — Gioielli, moda, alto di gamma.

```
Elegant living room: deep green velvet sofa, brass floor lamp, dark wood paneling, a marble coffee table, a large abstract painting, warm directional light. Palette: emerald, brass, walnut. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

### Garage del creator (`garage_creator`)

*Poster, LED, disordine controllato: sincero.* — UGC, tech, community giovani.

```
Creator garage studio: grey painted wall with a few framed posters, a wooden desk with two gaming chairs, a shelf with figures and a small LED panel glowing soft purple, a ring light off to the side. Palette: grey, purple, natural wood. A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty. A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.
```

## Le ricette (gli ingressi guidati)

### Una persona in campo

Un volto ricorrente che parla: prova sociale. Vive sulle foto dell'avatar.

- **🎥 Una persona che parla** (`persona_parla`) — Il tuo avatar racconta problema, prova e offerta, come un video girato col telefono.. *Quando:* La prima ad di quasi tutti: prova sociale, ripresa a mano, luce vera. Regge qualunque prodotto. Volto: si, copy: facoltativo, ~7 clip, ~40s. Esecuzione: `{"tipo":"progetto","stile":"ugc","flow":null,"formato":"9:16"}`.
  - decide: Stile UGC: ripresa a mano, luce vera, niente set
  - decide: Sette blocchi di vendita: gancio, problema, agitazione, dimostrazione, prova, offerta, invito
  - decide: Copy dalla tua Bibbia con le parole dei clienti — se non lo incolli tu
  - decide: Verticale 9:16, per Reels e TikTok
  - decide: Voce: la clip parla da sola in inglese; nelle altre lingue viene doppiata con la voce del brand
- **🎓 Un esperto e le prove** (`autority_prove`) — Un volto credibile spiega, e sotto ogni affermazione compare la prova: anatomia, macro, schermo.. *Quando:* Quando il prodotto ha un meccanismo da dimostrare. Il tuo copy comanda: ogni indicazione visiva diventa un inserto. Volto: si, copy: obbligatorio, ~10 clip, ~45s. Esecuzione: `{"tipo":"auto","framework":"autority","stile":"ugc","formato":"9:16","stile_broll":"anatomia_3d"}`.
  - decide: Il parlante è su fondo verde: la stessa clip si monta in mezzo schermo, in un angolo, sopra la prova
  - decide: Le prove hanno un mondo visivo loro (anatomia 3D): il contrasto dice che è una prova, non un'altra battuta
  - decide: Mai due inserti di fila; il copy resta parola per parola tuo
  - decide: Verticale 9:16
- **📦 Apro il pacco** (`unboxing`) — Mani, scatola, prodotto: la scoperta guidata dal tatto.. *Quando:* Prodotto fisico con una confezione che vale la pena mostrare. Con o senza volto. Volto: facoltativo, copy: facoltativo, ~7 clip, ~35s. Esecuzione: `{"tipo":"progetto","stile":"unboxing","flow":null,"formato":"9:16"}`.
  - decide: Stile unboxing: inquadrature strette, mani in campo, il prodotto entra dalla scatola
  - decide: Sette blocchi di vendita, il prodotto in mano nelle scene di dimostrazione
  - decide: Copy dalla Bibbia se non lo incolli tu
  - decide: Verticale 9:16
- **🗣 Un video lungo, letto da un avatar** (`lungo_avatar`) — Un avatar legge il copione INTERO in un file solo: la voce non si interrompe mai, e i b-roll ci vanno sopra.. *Quando:* Quando il copione supera il minuto: una VSL, una spiegazione, un video per la landing. Con le clip da 5-15 secondi lo stesso copione sono trenta generazioni e trenta occasioni perché il volto derivi. Volto: no, copy: obbligatorio, ~1 clip, ~180s. Esecuzione: `{"tipo":"guidato","href":"/studio/nuovo/lungo"}`.
  - decide: La spina è UN file: l'audio è continuo e non si spezza mai fra una scena e l'altra
  - decide: I beat li segnano le righe vuote del tuo copione: è lì che si appende una copertura
  - decide: Dice prima quanto dura, quanto costa e dove servirà un b-roll sopra
  - decide: Serve HeyGen collegato: è il motore che regge un copione intero

### Una conversazione

Intervista o podcast: set e camere bloccati prima del copione.

- **🎧 Intervista, uno in campo** (`podcast_singolo`) — Si vede l'ospite che risponde; le domande sono una voce fuori campo.. *Quando:* Una camera sola, metà delle clip da pagare. Il set e l'inquadratura si bloccano prima del copione. Volto: si, copy: obbligatorio, ~12 clip, ~60s. Esecuzione: `{"tipo":"guidato","href":"/studio/nuovo/podcast?modo=singolo"}`.
  - decide: Un luogo generato vuoto, poi la camera dell'ospite dentro quel luogo
  - decide: Chi parla si legge dal copione («Marco:»); le domande diventano voce fuori campo
  - decide: Ogni clip parte dallo stesso fotogramma: vestiti, luce e posizione non cambiano
- **🎙 Conversazione a due** (`podcast_due`) — Due volti, due camere fisse, si stacca dall'uno all'altro.. *Quando:* Quando l'ad è un dialogo vero. Serve un secondo avatar con le foto. Volto: due, copy: obbligatorio, ~16 clip, ~70s. Esecuzione: `{"tipo":"guidato","href":"/studio/nuovo/podcast?modo=conversazione"}`.
  - decide: Le due camere rispettano la regola dei 180 gradi: l'ospite guarda a sinistra, chi conduce a destra
  - decide: Stesso luogo, stessi vestiti, stessa inquadratura per tutta l'ad
  - decide: Chi parla si legge dal copione; dove non è scritto lo deduce Claude e tu ricontrolli

### Una voce che racconta

Nessuna clip parla: la voce è una sola, incisa dopo. Il formato più economico.

- **🎙️ Voce fuori campo, nessuno in campo** (`voce_broll`) — Una voce racconta e sotto scorre ciò di cui parla: prodotto, mani, numeri.. *Quando:* Il formato più economico: nessuna clip parla, quindi niente lip-sync e niente fuori sincrono. Il tuo copy decide le scene. Volto: no, copy: obbligatorio, ~9 clip, ~40s. Esecuzione: `{"tipo":"auto","framework":"voiceover_broll","stile":"ugc","formato":"9:16"}`.
  - decide: Il copione si taglia dove la voce respira, e ogni clip dura quanto il pezzo che copre
  - decide: Le clip sono mute e girano sul motore silenzioso (un quinto del prezzo)
  - decide: La voce è una sola, incisa dopo sul copione intero
  - decide: Verticale 9:16
- **📖 Voce fuori campo, con il protagonista** (`voce_racconto`) — La stessa voce, ma si vede la persona a cui la storia è successa.. *Quando:* Storia in prima persona. Il protagonista NON parla in camera: la bocca chiusa è scritta nel prompt. Volto: si, copy: obbligatorio, ~10 clip, ~45s. Esecuzione: `{"tipo":"auto","framework":"voiceover_racconto","stile":"ugc","formato":"9:16"}`.
  - decide: Il volto si alterna con ciò di cui parla: ritratti lunghi e inserti
  - decide: Le clip sono mute; la voce è una sola, incisa dopo
  - decide: Verticale 9:16

### Si vede il perché

Animazione e materia: il meccanismo diventa guardabile, e nel feed è contrasto.

- **🧱 Plastilina che spiega** (`clay_spiegazione`) — Il problema e il meccanismo modellati in clay: si vede benissimo che non è girato, ed è il vantaggio.. *Quando:* Lo stile più usato dai brand della piattaforma. Nessun volto da tenere coerente: economico e veloce da iterare. Volto: no, copy: facoltativo, ~7 clip, ~35s. Esecuzione: `{"tipo":"progetto","stile":"clay_pulita","flow":null,"formato":"9:16"}`.
  - decide: Stile clay pulita: materia, luce da set, camera fissa — il blocco di stile apre ogni prompt
  - decide: Sette blocchi di vendita; il copy dalla Bibbia se non lo incolli tu
  - decide: Nessun avatar: il personaggio è di plastilina e la sua identità è un blocco di testo ricopiato in ogni clip
  - decide: Verticale 9:16
- **🔬 La camera entra dentro** (`meccanismo_dentro`) — Intestino, articolazione, via aerea: il problema invisibile visto da dentro e in movimento.. *Quando:* Quando il vantaggio non è estetico ma di accesso: una telecamera lì non entra. Non è un diagramma da libro di scuola. Volto: no, copy: facoltativo, ~14 clip, ~108s. Esecuzione: `{"tipo":"progetto","stile":"cgi_meccanismo","flow":"problema_visivo","formato":"9:16"}`.
  - decide: Stile CGI del meccanismo: dentro e in movimento, chiesto esplicitamente
  - decide: Struttura «Problema visivo + meccanismo»: si vede il problema, poi come il prodotto lo risolve
  - decide: Copy dalla Bibbia se non lo incolli tu
  - decide: Verticale 9:16
- **🎭 Il monologo del cattivo** (`cattivo_animato`) — Il problema è un personaggio che si vanta delle sue difese; gli ingredienti arrivano uno per uno a smontarle.. *Quando:* Prodotto con più ingredienti e un pubblico che ha già provato altro. La spiegazione del meccanismo diventa la parte più guardabile. Volto: no, copy: facoltativo, ~14 clip, ~111s. Esecuzione: `{"tipo":"progetto","stile":"clay_puppet","flow":"monologo_cattivo","formato":"9:16"}`.
  - decide: Stile clay puppet: i personaggi hanno tre tratti ciascuno, ricopiati parola per parola in ogni clip
  - decide: Struttura in nove sezioni: difese del nemico, confessioni delle alternative, la squadra degli ingredienti, il contenitore
  - decide: Copy dalla Bibbia se non lo incolli tu
  - decide: Verticale 9:16

### Parto dal mio testo

Il copy è tuo: il sistema decide solo come girarlo, e te lo dice.

- **✦ Ho il copy: decidi tu come girarlo** (`copy_pronto`) — Incolli il testo e basta: formato, volto, stile e inquadratura li sceglie lui, e ti dice perché.. *Quando:* Quando il copione è già scritto e non vuoi rispondere a nessuna domanda. Ogni scelta è dichiarata e correggibile prima di spendere. Volto: facoltativo, copy: obbligatorio, ~9 clip, ~40s. Esecuzione: `{"tipo":"guidato","href":"/studio/nuovo/auto"}`.
  - decide: Legge il copy e propone il formato (voce fuori campo o esperto con prove), il volto, lo stile e l'inquadratura
  - decide: Ogni riga porta il suo perché e si corregge prima di creare
  - decide: La prima scena si vede prima di generare il resto
- **⚙ Decido tutto io** (`personalizza`) — Il wizard completo: ventinove stili, quaranta strutture, lingua e mercato, cartella.. *Quando:* Quando sai già cosa vuoi. Le altre ricette portano qui comunque, dopo la prima scena. Volto: facoltativo, copy: facoltativo, ~7 clip, ~40s. Esecuzione: `{"tipo":"personalizza"}`.

## Le lingue

| id | nome | densità | codice voce | registro |
|---|---|---|---|---|
| it | Italiano | 0.8 | it | Italiano parlato vero, colloquiale, frasi corte. Dai del tu. Prezzi in euro. Il pagamento alla consegna è una leva di fiducia, non un dettaglio logistico. Zero claim medici assoluti: mai «cura», «elimina per sempre», «guarisce». |
| en | Inglese | 1 | en | Plain spoken English, short sentences, second person. Prices in the local currency of the market. No absolute medical claims: never «cures», «eliminates forever», «heals». |
| pt | Portoghese | 0.82 | pt | Português europeu: tratamento por «tu» informal, conjugação e vocabulário de Portugal («telemóvel», «casa de banho», gerúndio raro — usa «estou a fazer», nunca «estou fazendo»). Preços em euros. Pagamento na entrega como prova de confiança. Sem alegações médicas absolutas: nunca «cura», «elimina para sempre». |
| pt-BR | Portoghese brasiliano | 0.82 | pt | Português brasileiro falado: «você», gerúndio natural («estou fazendo»), vocabulário do Brasil («celular», «banheiro», «legal»). Nunca construções de Portugal. Preços em reais. Tom próximo e caloroso, frases curtas. Sem alegações médicas absolutas. |
| fr | Francese | 0.85 | fr | Français parlé, phrases courtes, tutoiement. Prix en euros. Le paiement à la livraison est un argument de confiance. Aucune allégation médicale absolue : jamais « guérit », « élimine définitivement ». Éviter le registre publicitaire pompeux. |
| es | Spagnolo | 0.82 | es | Español hablado de España, tuteo, frases cortas. Precios en euros. El pago contra reembolso es una palanca de confianza. Sin afirmaciones médicas absolutas: nunca «cura», «elimina para siempre». |
| de | Tedesco | 0.72 | de | Gesprochenes Deutsch, kurze Sätze, «du» statt «Sie» (Social-Media-Register). Preise in Euro. Keine absoluten Gesundheitsversprechen: niemals «heilt», «beseitigt für immer». Deutsche Wörter sind lang: lieber zwei kurze Sätze als ein Kompositum. |
| nl | Olandese | 0.8 | nl | Gesproken Nederlands, korte zinnen, «je» in plaats van «u». Prijzen in euro's. Nuchtere toon: Nederlandse kijkers haken af bij overdreven reclametaal. Geen absolute medische claims: nooit «geneest», «verwijdert voorgoed». |
