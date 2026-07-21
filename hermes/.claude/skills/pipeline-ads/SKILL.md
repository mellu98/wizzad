---
name: pipeline-ads
description: Pipeline di produzione creatività ads: AD1 di controllo, stile di riferimento, AD2 variante, review. Usala quando il brief chiede nuove ads, varianti creative o un batch di test.
---

# Pipeline ads

## Procedura (flusso AD1 → stile → AD2 → review)
1. Dal brief: angle assegnato, formato richiesto (statica/video), quantità.
2. **AD1 (controllo)** — crea il brief creativo della prima ad:
   hook (testo + visual), corpo/beat del video o layout della statica,
   CTA. L'AD1 esprime l'angle nel modo più diretto possibile.
3. **Stile di riferimento** — applica le regole di
   `05-art-direction/regole.md` (palette, tono visivo, elementi
   obbligatori/vietati da `cosa-non-fare.md`). Elenca esplicitamente quali
   regole hai applicato. Se una regola manca per il caso in esame → `GAP:`.
4. **AD2 (variante)** — clona AD1 cambiando UN SOLO elemento dichiarato
   (hook, oppure visual di apertura, oppure CTA) e scrivi quale ipotesi
   di test rappresenta ("AD2 testa se ...").
5. **Review** — passa AD1+AD2 alla skill `compliance-check` (verifier)
   prima della consegna. Il report include il verdetto ricevuto.

## Formato output (obbligatorio)
Per ogni ad:
```
### <NOME AD: brand-angle-formato-v1>
Hook: ...
Visual/beat: ...
CTA: ...
Regole art-direction applicate: [...]
Ipotesi di test (solo AD2): ...
```
Naming: `<brand>-<angle-slug>-<formato>-v<n>`. <!-- DA PERSONALIZZARE: naming convention -->

## Regole
- Mai due elementi cambiati tra AD1 e AD2: il test deve essere leggibile.
- Il visual non deve mai violare `cosa-non-fare.md`: in dubbio, escalation.
- <!-- DA PERSONALIZZARE: tool di produzione (KIE AI, editor video, ecc.) e formati export -->
