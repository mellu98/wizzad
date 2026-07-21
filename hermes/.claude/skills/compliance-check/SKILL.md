---
name: compliance-check
description: Checklist di conformità di un output contro la Bibbia del brand (compliance, cosa-non-fare, dati canonici). Usala per la verifica finale di qualunque output prima dell'accettazione.
---

# Compliance check

## Procedura
1. Input: output da verificare + criteri del brief + sezioni Bibbia:
   `05-art-direction/compliance.md`, `05-art-direction/cosa-non-fare.md`,
   `06-base-dati/dati-canonici.md`.
2. Checklist in quest'ordine (stop alla prima violazione grave):
   a. **Claim**: ogni affermazione su prodotto/risultati è coperta da
      dati canonici o da `01-product/`? Claim scoperto = violazione.
   b. **Divieti**: l'output viola una voce di `cosa-non-fare.md`?
   c. **Compliance piattaforma**: promesse mediche assolute, garanzie
      di risultato, riferimenti a condizioni personali (policy Meta),
      prezzi/garanzie diversi dai canonici.
   d. **Criteri del brief**: ogni criterio di successo è soddisfatto?
3. Verdetto (uno solo): `ACCETTATO` | `DA RIFARE` (criteri brief non
   soddisfatti → elenco puntuale) | `NON CONFORME` (violazione Bibbia →
   cita file e voce violata per ogni violazione).

## Formato output (obbligatorio)
```
VERDETTO: <ACCETTATO|DA RIFARE|NON CONFORME>
| Check | Esito | Riferimento |
|---|---|---|
| Claim coperti | ok/violazione | dati-canonici.md §... |
| Divieti | ... | cosa-non-fare.md §... |
| Compliance piattaforma | ... | compliance.md §... |
| Criteri brief | ... | criterio #... |
```

## Regole
- Il check giudica, non corregge: nessuna riscrittura dell'output.
- In dubbio tra DA RIFARE e NON CONFORME vince NON CONFORME.
- Sezioni compliance vuote: per output destinati a PUBBLICAZIONE
  (ads, landing, prelander) → DA RIFARE con `GAP:`; per ricerca/analisi
  interna → check non applicabile, segnala solo il `GAP:`.
