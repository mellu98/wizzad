---
name: analisi-competitor
description: Analizza i competitor di un brand DTC su prezzi, angle, funnel e offerta. Usala quando il brief chiede analisi competitor, benchmark di mercato o studio di un concorrente specifico.
---

# Analisi competitor

## Procedura
1. Conferma dal brief: brand attivo, mercato (default: Italia), numero
   competitor richiesti, criteri di scelta (diretti per prodotto o per avatar).
2. Individua i competitor: Meta Ads Library (inserzionisti attivi sulla
   categoria), SimilarWeb (traffico e sorgenti), ricerca organica/marketplace.
   Escludi chi non è attivo in advertising da >60 giorni salvo richiesta.
3. Per OGNI competitor compila la scheda (formato sotto):
   a. **Offerta**: prodotto, prezzo visibile, bundle/quantità, sconto,
      COD disponibile sì/no, spedizione (costo/tempi dichiarati).
   b. **Angle**: i 2-3 angle dominanti nelle ads attive (testo hook +
      meccanismo della promessa), da Ads Library con data di prima messa in run.
   c. **Funnel**: percorso reale cliccando l'ad — prelander? landing diretta?
      quiz? — e struttura della pagina di vendita (sezioni, form COD).
   d. **Segnali di forza**: numero ads attive, longevità delle ads
     (ads in run da >30gg = probabilmente profittevoli), traffico stimato.
4. Confronta con `03-competitor/analisi-competitor.md` della Bibbia:
   segnala nel report solo ciò che è NUOVO o CAMBIATO (delta, non fotocopie).
5. Chiudi con: 3 opportunità concrete per il nostro brand (gap di offerta,
   angle non presidiati, debolezze di funnel) ordinate per impatto atteso.

## Formato output (obbligatorio)
```
## Competitor: <nome> — osservato il <data>
| Campo | Valore | Fonte |
|---|---|---|
| Prezzo/offerta | ... | link |
| Angle dominanti | ... | Ads Library (in run dal ...) |
| Funnel | ... | percorso cliccato |
| Segnali | N ads attive, ... | ... |
```
Poi: `## Delta vs Bibbia` e `## Opportunità (top 3)`.

## Regole
- Ogni affermazione ha una FONTE (link o percorso di osservazione + data).
- Numeri non osservabili → "non rilevabile", mai stime inventate.
- Prezzi sempre in € col formato del sito osservato.
