# L'editing di un'ad — come si usa, in ordine

L'editor (`/studio/<id>/editor`) non renderizza: DECIDE. La decisione è un
documento (`studio_projects.montaggio`) che l'anteprima nel browser e il
render leggono con le stesse regole (`lib/studio/montaggio.ts`, puro, prove
in `scripts/prova-montaggio.ts`). Tutto ciò che vedi nell'anteprima è ciò
che esce dal render — suono compreso.

## Il flusso, in cinque passi

1. **La prima bozza non si costruisce: arriva.** Aprendo l'editor la
   scaletta c'è già (tutte le scene in ordine), e «Proponi un montaggio»
   la fa rifare al montatore AI con un'istruzione tua («apri con la scena
   più forte, asciuga il centro»). La proposta è una BOZZA: si guarda, e
   «Torna a com'era» è a un clic. Chi non vuole nemmeno guardare preme
   **«Monta da solo (MP4)»**: proposta + salvataggio + render in coda, un
   gesto (piani con l'autoediting).
2. **Il ritmo.** Tagli al playhead (✂ divide il segmento in due), riordino
   (◀ ▶), **duplica** (⧉, per un eco o un B-roll ripetuto), togli. Le card
   di testo coprono i beat deboli: costano zero e sui numeri rendono più
   di una clip.
3. **Gli stacchi.** Di default il taglio è netto — è il linguaggio delle
   ad. Dove serve un respiro (cambio di mondo visivo, prima della CTA) lo
   **stacco morbido** entra con una dissolvenza da nero di otto frame.
   Uno, due per ad: se sono ovunque non sono un respiro, sono fiato corto.
4. **Sopra e sotto: scritte, sottotitoli, musica.** Le scritte vivono sui
   tempi del montaggio (brevi, mai due insieme); i sottotitoli automatici
   si spengono con una spunta. La **musica** è la TUA traccia — niente
   catalogo incluso: una musica senza licenza in un'ad è un reclamo Meta —
   con due volumi: il sottofondo (18% di default) e il **sotto-parlato**
   (7%), su cui scende DA SOLA negli intervalli in cui qualcuno parla.
   Gli intervalli li calcola la stessa funzione per anteprima e render.
5. **La consegna.** «Salva il montaggio», poi tab Finale: «Montalo per me
   (MP4)» se il piano ha l'autoediting, altrimenti il pacchetto Remotion
   (che ora scarica anche voce unica e musica: renderizza pure offline).

## Le regole che non si negoziano

- **L'anteprima non mente**: stessi confini, stessi intervalli, stesse
  regole del render. Una divergenza fra i due è un bug, non una sfumatura.
- **Il montatore AI propone, non applica** — e non riscrive mai le
  battute: taglia e dispone, lo stesso confine della variante.
- **La musica non compete con la voce**: il sotto-parlato non può superare
  il volume normale (la normalizzazione lo impone — un ducking che alza è
  un refuso).
- **Il documento si normalizza a ogni ingresso**: id inesistenti scartati,
  tagli riportati dentro la clip, musica senza URL http rifiutata e
  dichiarata. Browser e modello hanno la stessa autorità: nessuna.

## Cosa resta da costruire (in ordine di resa)

1. Sottotitoli precisi sulle clip parlate (Scribe sull'audio delle clip).
2. Fade-out d'uscita e dissolvenza incrociata vera (oggi: fade-in da nero).
3. Waveform della musica in timeline, per allineare gli accenti ai tagli.
4. Preset di scritte (hook giallo, CTA a piena larghezza) invece del testo libero.
