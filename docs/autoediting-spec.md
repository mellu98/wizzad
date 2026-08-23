# Autoediting — dove sta, cosa manca, in che ordine

L'autoediting è la promessa dei piani B e C: dall'ad generata all'MP4 senza
CapCut. Non è UNA feature: è una catena, e ogni anello ha un posto preciso.

## La catena oggi

1. **Il montaggio è un documento** (`studio_projects.montaggio`, jsonb):
   ordine, tagli, card di testo, scritte, sottotitoli on/off. L'anteprima del
   browser e il pacchetto Remotion lo leggono con le stesse regole
   (`lib/studio/montaggio.ts`, puro).
2. **Il montatore AI propone, non applica** (`lib/studio/montaggio-ai.ts`):
   riceve copione, durate e materiale, restituisce una bozza che passa da
   `normalizzaMontaggio` come qualunque cosa arrivi dal browser.
   **Gated**: è la funzione di piano `autoediting` (B, C, dev, beta) — il
   montaggio a mano resta di tutti.
3. **Il pacchetto Remotion** (`lib/studio/remotion.ts`): props, sorgenti,
   sottotitoli cronometrati, `scarica-assets.mjs` (gli URL scadono),
   card di testo per le scene senza clip.
4. **La coda di render** (`studio_render_jobs`, migration 0114): il bottone
   «Montalo per me (MP4)» nella tab Finale accoda; un **worker** —
   `scripts/render-worker.mjs`, una macchina qualunque con Node — reclama
   dalla rotta token `/api/studio/callback/render/<token>`, renderizza,
   carica l'MP4 nello storage con un upload firmato e consegna. La
   piattaforma **rilegge lo storage** prima di dichiarare fatto.
   Gli URL macchina si leggono da superadmin: `GET /api/admin/macchine`.

### Regole ferme

- La piattaforma non renderizza mai: prepara e verifica. Un render su
  serverless è una funzione occupata per minuti per ciò che una macchina
  vera fa gratis.
- Un solo job aperto per progetto (indice unico sugli aperti): premere due
  volte è UN montaggio.
- Una consegna senza file nello storage viene rifiutata: `fatto` è una
  parola che si guadagna con la rilettura.
- Una presa orfana (worker morto) torna in attesa dopo 30 minuti.
- L'errore del worker si consegna intero: un job fallito con la ragione
  scritta vale più di un job sparito.

## Cosa manca, in ordine di resa

1. **Sottotitoli precisi sulle clip parlate.** Oggi il karaoke è preciso solo
   con la voce unica (timestamp reali); sulle clip con audio nativo i tempi
   sono stimati sulla lunghezza delle parole. Il pezzo che manca: passare
   l'audio delle clip da Scribe (il Clipping lo fa già per i long-form) e
   scrivere i tempi veri in `props.json`. Costo per ad: centesimi.
2. **Musica.** Non esiste in nessun punto della catena. Serve una piccola
   libreria di tracce licenziate per mood (tabella `studio_musiche`, non
   file nel repo), la scelta nel documento di montaggio, e il mix in
   Remotion a volume dichiarato sotto il parlato. Senza licenza vera non si
   spedisce: una traccia rubata in un'ad è un reclamo Meta.
3. **Worker gestito.** Oggi il worker è la macchina di chi amministra —
   giusto per partire, ma «autoediting» venduto a N clienti vuole una
   macchina sempre accesa: un VPS da pochi euro con `--loop` è sufficiente
   (il render è CPU, non GPU). La coda già regge più worker in parallelo:
   la presa è atomica.
4. **«Monta da solo» in un gesto**: proposta del montatore AI applicata +
   render accodato, per chi non vuole nemmeno aprire l'editor. I pezzi
   esistono entrambi; manca solo il filo, e va dichiarato come bozza
   applicata — mai silenzioso.
5. **Notifica a consegna**: l'MP4 pronto mentre la pagina è chiusa oggi si
   scopre riaprendo. Un'email o una notifica in topbar chiude il giro.

## I piani, per chiarezza

| | A | B | C |
|---|---|---|---|
| Editor a mano + pacchetto Remotion | ✓ | ✓ | ✓ |
| Montatore AI (proposta) | — | ✓ | ✓ |
| «Montalo per me» (MP4 dal worker) | — | ✓ | ✓ |
| Corsia preferenziale in coda di generazione | — | — | ✓ |
