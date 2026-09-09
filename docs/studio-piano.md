# Lo Studio — linea guida, aree, piano

Scritto il 07/09/2026 a partire da tre cose: come si è lavorato in questa sessione (sette correzioni nate da un utente che premeva un bottone e «non succedeva niente»), i dati reali del database (36 ads, 750 generazioni), e cinque audit del codice fatti da agenti in parallelo (percorso principale, coda e generazioni, traguardo, ingressi, funzioni laterali e rotte).

## La linea guida

**Un'ad è finita quando c'è un MP4. Tutto ciò che sta prima deve avvicinare quel punto; tutto ciò che non ci porta si nasconde.**

Cinque regole che ne discendono, e ognuna è stata violata da un caso reale:

1. **Un percorso, un prossimo passo, un traguardo che si chiude da solo.** Undici ads su trentasei avevano tutte le clip e restavano «bozza»: nessun evento scriveva mai «pronta», il tracker non diceva mai «hai finito», e la consegna era un muro tecnico (scaricare quindici file, `npm install`, `npm run render`).
2. **Nessuna azione muta.** Sei funzioni dello Storyboard finivano in `if (ok) refresh()` senza ramo di errore. «Il bottone non fa niente» è la frase con cui l'utente descrive un errore che non gli è stato mostrato.
3. **Lo stato si calcola, ma quando è terminale si dichiara.** `status` passava a `producing` e non si muoveva più; lo stato vero (`statoAd`) si calcola dalle scene, e `ready` lo scrive solo un MP4 riletto nello storage.
4. **Ciò che si paga si conferma prima, e ciò che è stimato non si chiama reale.** Rigenerare il frame di una scena finita buttava la clip senza avviso; `cost_actual` conteneva la stima ricopiata e ogni card diceva «reale».
5. **Le funzioni laterali si propongono dove servono, non in una barra.** Luoghi 2, ambienti 0, preset 0 su sette brand: non perché inutili, ma perché la Direzione diceva «nessun luogo» senza un link, e Preset stava in una sola delle quattro navigazioni scritte a mano — quella che il piano solo-Studio non monta.

## I dati che hanno guidato le scelte

| Misura | Valore | Cosa dice |
|---|---|---|
| Ads create | 36 (+2 native) | media 23 battute |
| Ads con tutte le clip | 16 | di cui **11 ancora «draft»**, 2 «ready» |
| Ads con un montaggio salvato | 4 | il traguardo non viene raggiunto |
| Render «Montalo per me» accodati | 3 | **in attesa dal 23/08**: nessun worker li ha mai presi |
| Generazioni | 440 immagini, 300 clip | 48 errori, 36 di un giorno solo (chiave sbagliata) |
| Chiamate Claude per funzione | regie 170, tutto il resto ≤ 6 | il lavoro vero è copione → regia → frame → clip |
| Luoghi / ambienti / preset | 2 / 0 / 0 | funzioni non raggiungibili da dove servono |
| Voci di coda | 108 avviate, 12 fallite | i motivi delle fallite non erano visibili dopo un reload |

## Le situazioni d'uso (le prove su cui si è ragionato)

1. **L'ad da 33 scene del podcast.** Genera tutto, chiude la scheda, torna: un frame in volo, ripreme «Genera tutto» → prima si accodava un secondo frame per la stessa scena (doppio addebito). Ora il piano esclude ciò che è in volo.
2. **Il conto KIE finisce a metà.** Le immagini (8 crediti) continuano a uscire, le clip (220) no. Il bottone «Genera clip» non faceva niente perché il motivo stava in cima alla pagina; ora sta sulla scena, dice che non è la regia e che non è stato prenotato niente.
3. **La scena finita da rifare.** Rigenerare il frame di una scena con la clip la perdeva senza avviso: ora chiede conferma e dice quanto costa.
4. **«Montalo per me».** Accodava un render che nessuno prendeva, sotto la frase «puoi chiudere la pagina». Ora il worker è un workflow di GitHub Actions (a orario ogni due ore, o subito con la sveglia), la pagina conta da quanto aspetta e, oltre le due ore e mezza, dice che il worker non sta girando e cosa fare intanto.
5. **Il budget «a zero» con le clip che escono.** La pagina leggeva il tetto di oggi, la prenotazione quello della settimana: il badge mentiva. Ora leggono la stessa vista.
6. **L'account in inglese col copione italiano.** Cinque selettori dicevano «lingua del brand» senza dire quale: ora la mostrano.
7. **L'inserto b-roll scritto a mano** (sessione precedente): nasceva senza regia e «Genera tutto» lo saltava in silenzio.
8. **Il testo dentro una statica italiana** (sessione precedente): gli accenti escono, le parole si rompono — il testo si rilegge prima di pubblicare.

## L'albero di lavoro

```
Lo Studio più semplice
├── A. Il traguardo                                   [P0 — fatto in questa sessione]
│   ├── A1 worker di render gestito (GitHub Actions + sveglia)     ✓
│   ├── A2 «ready» scritto dalla consegna verificata                ✓
│   ├── A3 Finale: attesa contata, verità sul worker                ✓
│   ├── A4 prossimo passo a clip complete → «Montalo per me»        ✓
│   ├── A5 «Monta da solo» in un gesto da fuori l'editor            P1
│   ├── A6 zip del pacchetto invece di quindici file                P1
│   └── A7 notifica a MP4 pronto (topbar/email)                     P2
├── B. Il percorso principale (StudioBoard)          [P0 — fatto]
│   ├── B1 sei azioni mute che ora parlano; testo mai perso         ✓
│   ├── B2 conferma su rigenera frame con clip                      ✓
│   ├── B3 budget finito: bottoni spenti con la guida accanto       ✓
│   ├── B4 badge budget sulla stessa vista della prenotazione       ✓
│   ├── B5 card scena: 43 controlli → mostrare per stato            P1
│   ├── B8 «da dirigere» è un'azione: scrive le regie mancanti      ✓ (09/09)
│   ├── B9 il nome dell'ad si cambia dal breadcrumb                 ✓ (09/09)
│   ├── B6 «Voce» e «Audio» a più livelli con vocabolari diversi    P1
│   └── B7 polling con backoff anche fuori da «Genera tutto»        P2
├── C. Le generazioni (coda, jobs)                   [P0 — fatto]
│   ├── C1 rifiuto del provider scritto sulla scena                 ✓
│   ├── C2 voce di coda fallita scritta sulla scena                 ✓
│   ├── C3 cost_actual solo se confermato                           ✓
│   ├── C4 presa server-side per (scena, tipo) sul bottone singolo  ✓
│   ├── C5 il piano non riaccoda l'in-volo                          ✓
│   ├── C6 job scaduti chiusi a ogni callback del fornitore         ✓
│   └── C7 riprova automatica anche sul bottone singolo             P2
├── D. Gli ingressi                                  [P0/P1 — builder]
│   ├── D1 lingua ereditata visibile in tutti i selettori           ✓
│   ├── D2 Auto: avatar solo dove finisce in clip, luogo, stile     ✓
│   ├── D3 creazione scene autority in un posto solo                ✓
│   ├── D4 bozza anche per Auto                                     ✓
│   ├── D5 pilota anche su «copia il copy» e gallery framework      P1
│   ├── D6 un ingresso unico che smista → /studio/nuovo a ricette     ✓ (09/09)
│   └── D7 foto vera del set/posa come bypass a KIE                 P1
├── E. Le funzioni laterali e la navigazione         [P0/P1 — builder]
│   ├── E1 una lista di navigazione sola (Preset e Controllo dentro)✓
│   ├── E2 Native/Doppia/Assistente raggiungibili                   ✓
│   ├── E3 «Aggiungi un luogo» porta dove si crea                   ✓
│   ├── E4 i bloccanti della Direzione hanno un link                ✓
│   ├── E5 una pagina per gli ambienti                              P1
│   └── E6 Discovery fuori dalla nav finché non esiste              ✓
└── F. Le rotte che dicevano ok senza aver scritto   [P0 — builder]
    ├── F1 voce unica / allinea: rilettura di vo_url                ✓
    ├── F2 asset audio, asset di progetto, scena native, transcript ✓
    └── F3 «dividi» si ferma se il delete fallisce                  ✓
```

P0 = fatto in questa sessione. P1 = prossima sessione, un giorno di lavoro ciascuno. P2 = dopo.

## Le prossime tre cose, in ordine

1. **A5 + A6 — la consegna in un gesto.** Un bottone «Monta da solo» fuori dall'editor (proposta AI + salva + render) e un unico zip per chi monta a mano. È il pezzo che separa «tutte le clip» da «un file».
2. **B5 — la card scena per stato.** Quarantatré controlli su una card: si mostrano quelli del passo in corso, il resto dietro «⋯».
3. **D8 — «salva come ricetta».** Un'ad che ha funzionato diventa una ricetta del brand (stile, struttura, volto, voce): la seconda ad uguale si fa in tre clic. Oggi le ricette sono solo quelle di piattaforma (`lib/studio/ricette.ts`).

D6 è fatto il 09/09: `/studio/nuovo`, le ricette, gli scenari in `docs/studio-scenari.md`.

## Cosa serve da chi amministra (una volta)

- GitHub → Settings → Secrets → Actions: `RENDER_WORKER_URL` = l'URL del collettore col token (si legge da superadmin, `GET /api/admin/macchine`). Senza, il workflow si ferma subito e lo scrive.
- Vercel (facoltativo, per partire entro un minuto invece che al giro a orario): `GITHUB_RENDER_REPO` = `owner/repo`, `GITHUB_RENDER_TOKEN` = fine-grained PAT con Contents read/write.
