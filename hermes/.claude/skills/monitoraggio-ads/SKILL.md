---
name: monitoraggio-ads
description: Monitoraggio periodico delle ads proprie e dei competitor via Meta Ads Library. Usala per check ricorrenti, delta settimanali o quando il brief chiede cosa è cambiato nel mercato.
---

# Monitoraggio ads

## Procedura
1. Leggi la baseline in `03-competitor/monitoraggio.md` (ultimo snapshot).
2. Per ogni soggetto monitorato (nostro brand + competitor elencati in Bibbia):
   Meta Ads Library → ads attive ora: numero, formati (statica/video/carosello),
   hook nuovi, ads sparite rispetto alla baseline.
3. Classifica ogni delta: NUOVO (ad/angle mai visto), SCALATO (più varianti
   dello stesso angle), SPENTO (ad longeva sparita — segnale forte), INVARIATO.
4. Se un competitor ha lanciato un funnel nuovo, percorrilo e annota le
   differenze rispetto alla scheda in Bibbia.
5. Output: tabella delta + massimo 3 segnali che meritano azione.

## Formato output (obbligatorio)
```
## Monitoraggio del <data> (baseline: <data baseline>)
| Soggetto | Delta | Dettaglio | Segnale |
|---|---|---|---|
```
Poi: `## Da fare secondo me` (max 3 righe, una per segnale azionabile).

## Regole
- Il delta si calcola SOLO contro la baseline in Bibbia: se manca la
  baseline → riga `GAP:` e produci lo snapshot completo come prima baseline.
- Un'ad longeva che sparisce vale più di dieci ads nuove: segnalala sempre.
