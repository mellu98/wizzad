# Skill «ad-podcast» — due voci, una conversazione, il prodotto dentro

Skill versionata in `hermes_skills` (`name = 'ad-podcast'`, versione 1). Il
corpo sta lì, non qui: questo documento spiega **cosa è stato adattato** dal
metodo di origine e **perché**, che è la parte che si perde rileggendo la
skill fra sei mesi.

La matematica sta in `lib/studio/podcast-parlanti.ts` — **funzione pura**, 42
prove in `scripts/prova-podcast-parlanti.ts`.

---

## Il formato

Una clip verticale che sembra un ritaglio di podcast vero: due persone ai
microfoni, una racconta un problema risolto, il prodotto entra come consiglio.
Funziona perché non si legge come pubblicità.

**La legge dell'80%: il realismo sta nel copione.** I modelli fanno già volti,
voci e stanza credibili da soli. Quello che smaschera un podcast finto è un
dialogo che nessuno direbbe.

---

## Tre cose adattate, e la ragione di ognuna

### 1. FLUX 3.0 non esiste in catalogo

Il metodo di origine lo prescrive come modello obbligatorio. **Verificato su
`ai_models`, tutti i brand: non c'è.** I video disponibili sono Kling 3.0,
Sora 2, InfiniteTalk e Kling Lip-Sync (più Veo 3 Fast, spento).

Lasciarlo scritto sarebbe stato il caso peggiore, e il progetto ha già una
regola contro esattamente questo: *«un id inventato non fallisce, genera l'ad
di nessuno»*, e il capability gate — *«non dichiarare una capability soltanto
perché compare nelle istruzioni: deve corrispondere a un tool realmente
disponibile»*.

La skill quindi dichiara la mancanza, elenca i modelli veri con il loro id, e
rimanda alla catena di scelta del sistema: modello chiesto → modello del
progetto → predefinito → **altrimenti non parte e lo dice**.

### 2. La durata non si stima con «parole ÷ 3»

Il metodo di origine propone quella formula. Questo progetto ha **già** una
tabella durata→parole, misurata sulla propria uscita e differenziata per
lingua, in `prompting.ts` — ed è quella che decide il prompt di ogni clip.

Due tabelle per la stessa grandezza fisica sono due verità, e la seconda
diverge alla prima ritaratura. `secondiPerParole()` cerca sulla tabella che
c'è già, quindi il ritmo si corregge in un posto solo.

Le due sono compatibili: la tabella dà circa 3,5 parole al secondo a dieci
secondi, il «÷ 3» è appena più prudente.

### 3. Lo spezzamento guarda i secondi, non le parole

Il metodo dice «spezza sopra le ~45 parole». Quella soglia è il tetto di 15
secondi tradotto in inglese: **in una lingua più lenta cade prima**, e su un
copione italiano produrrebbe clip fuori finestra. `generazioniDi()` misura
direttamente i secondi, con la tabella della lingua giusta.

E si ferma **alla battuta**: una generazione contiene sempre almeno una
battuta intera. Tagliare a metà frase darebbe una clip che finisce a bocca
aperta, e le due metà non si ricuciono — hanno due voci diverse, perché ogni
generazione rifà la voce.

---

## Il conto che giustifica il formato

Tre proprietà del modello, e tutte e tre puntano nella stessa direzione:

1. **un volto per generazione** → i due parlanti si generano separati;
2. **finestra 5–15 secondi** → una battuta sola non arriva al minimo e torna
   imbottita di silenzio;
3. **ogni generazione rifà la voce** → il timbro è coerente solo *dentro* una
   generazione.

> **Un parlante = una generazione**, o il minor numero possibile.

Su un copione a due voci da nove battute: **due generazioni invece di nove**.
Generare una clip per battuta costa il triplo *e* cambia voce a ogni taglio —
è l'errore che il piano esiste per impedire.

`pianoPodcast()` restituisce entrambi i numeri affiancati, così la differenza
si vede prima di pagare la prima clip.

---

## Cosa il piano si rifiuta di far passare

| Rilievo | Perché |
|---|---|
| Un parlante solo | Non è un podcast, è un monologo: il formato regge perché si origlia |
| Più di due parlanti | Ogni volto è una generazione e un fotogramma in più, e il formato non ci guadagna |
| Meno di 6 battute | È uno scambio, non una conversazione |
| Più di 12 battute | La clip esce dal formato |
| Una generazione sotto i 5s | Il modello riempirà di silenzio |
| Una battuta sola oltre i 15s | Va spezzata **nel copione**: lo spezzamento non entra dentro una frase |
| Un parlante senza voce dichiarata | Un parlante spezzato senza voce identica diventa due persone |

---

## Cosa il formato riusa, invece di rifarlo

Il percorso guidato esiste già (`/studio/nuovo/podcast`, `lib/studio/podcast.ts`)
e blocca il materiale **prima del copione** — i due avatar, il set generato
vuoto, le due inquadrature dentro quel set. Quell'ordine non è negoziabile e
non andava riscritto: la skill ci si appoggia.

Stessa cosa per `copione-dialogo.ts`, che riconosce chi parla da «Marco:»,
«HOST:», «D:» senza chiamare nessun modello.
