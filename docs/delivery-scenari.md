# Delivery — 50 scenari d'uso, e cosa succede davvero

Questo documento non descrive cosa il sistema dovrebbe fare: dice, scenario
per scenario, **cosa succede oggi**. Serve a due cose — decidere cosa
costruire dopo, e accorgersi quando qualcosa smette di funzionare.

Le colonne sono tre:

- **✅ fatto** — funziona, ed è stato provato;
- **⚠️ a metà** — il pezzo c'è ma manca la strada per usarlo, oppure funziona
  solo nel caso semplice;
- **❌ manca** — non esiste.

Un ⚠️ è più pericoloso di un ❌: la funzione sembra esserci.

---

## Parte A — la plancia (superadmin)

| # | Scenario | Dove | Stato |
|---|---|---|---|
| A1 | Aggiungo un cliente: nome, pacchetto, coach, data di inizio, call comprate | `/admin/delivery` → ＋ cliente | ✅ |
| A2 | Il cliente parte da metà percorso perché l'onboarding l'ha già fatto | riga espansa → «parte dalla tappa» | ✅ |
| A3 | Cambio il pacchetto di un cliente e il percorso lo segue | select in riga | ✅ |
| A4 | Assegno un coach e la tranche 1 matura da sola | select coach in riga | ✅ |
| A5 | Metto un cliente in pausa, lo chiudo, lo segno perso | select stato | ✅ |
| A6 | Guardo a che punto è ognuno senza chiedere a nessuno | colonna «a che punto è» | ✅ |
| A7 | Vedo quante call restano, e «illimitate» resta illimitate | colonna «rimaste» | ✅ |
| A8 | Vedo chi non ha la prossima call in calendario | allarmi in cima | ✅ |
| A9 | Vedo chi è fermo da più di due settimane | allarmi | ✅ |
| A10 | Vedo se fra due call manca una tappa | allarmi · `buchi()` | ✅ |
| A11 | Vedo se fra due call è passato molto più tempo del solito di quel cliente | allarmi · `buchi()` | ✅ |
| A12 | Aggiungo un coach e gli accendo l'accesso | `/admin/delivery/coach` | ✅ |
| A13 | Spengo l'accesso di un coach in pausa senza perderne la storia | interruttore `accesso` | ✅ |
| A14 | So quanto devo a un coach questo mese, voce per voce | `/admin/delivery/coach/<id>` | ✅ |
| A15 | Registro un pagamento e vedo il residuo | azione `pagamento` | ✅ |
| A16 | Rinegozio un contratto senza riscrivere il passato | `contratto_crea`, versionato | ✅ |
| A17 | Registro un bonus (upsell, DFY, recensione) | azione `bonus` | ✅ |
| A18 | Valuto una call del coach e vedo se passa al Livello 2 | `valuta` · `v_del_livello` | ✅ |
| A19 | Creo un percorso nuovo per una linea di prodotto | `/admin/delivery/percorsi` | ✅ |
| A20 | Aggiungo, rinomino, elimino tappe di un percorso | idem | ✅ |
| A21 | Una tappa con call registrate non si può eliminare per sbaglio | rifiuto dal server | ✅ |
| A22 | Collego ogni tappa alla sua procedura, o le collego tutte dai titoli | menu · `collega_procedure` | ✅ |
| A23 | Importo una procedura esportata da Notion (Markdown o HTML) | `/admin/procedure` → importa | ✅ |
| A24 | Reimporto la stessa procedura corretta e non nasce un doppione | identità per titolo + padre | ✅ |
| A25 | Guardo cosa diceva una procedura prima dell'ultima modifica | storico sotto la pagina | ✅ |
| A26 | Riporto una procedura a una versione precedente | «riporta a questa versione» | ✅ |
| A27 | Invito una persona esterna a un solo spazio, non al software | `/admin/procedure` → inviti | ✅ |
| A28 | Vedo chi è entrato nelle procedure, dove, e per quanto | registro visite | ✅ |
| A29 | Carico una trascrizione e la faccio confrontare con la procedura | `/admin/delivery/trascrizioni` | ✅ |
| A30 | Le novità emerse restano proposte finché non le approvo | `del_integrazioni` | ✅ |
| A31 | Cerco una parola in tutte le procedure | ricerca in `/admin/procedure` | ✅ |
| A32 | So quali argomenti conviene registrare come lezione | `/admin/delivery/lezioni` | ✅ |
| A33 | Tengo i colloqui con le domande giuste e uno score | — | ❌ |
| A34 | Traccio le call di formazione con i nuovi coach | il tipo `formazione` esiste, nessuna UI | ⚠️ |
| A35 | Passo un cliente a un altro coach e il nuovo trova tutto | le call ci sono, manca il fascicolo unico | ⚠️ |
| A36 | Assegno una cosa da fare a un coach | `task_assegna` | ✅ |
| A37 | Carico i clienti in blocco da un export | — | ❌ |
| A38 | Do a un cliente un percorso senza mappa e me ne accorgo | «percorso senza mappa» in tabella | ✅ |

## Parte B — il coach

| # | Scenario | Dove | Stato |
|---|---|---|---|
| B1 | Apro la mia settimana e vedo cosa devo fare oggi | `/coach` | ✅ |
| B2 | Guardo il mese come su un calendario | vista «mese» | ✅ |
| B3 | Guardo solo l'elenco di cosa è in scadenza | vista «elenco» | ✅ |
| B4 | La vista che scelgo resta quella la volta dopo | `localStorage` | ✅ |
| B5 | Clicco una voce e vedo tutto quello che serve | pannello | ✅ |
| B6 | Sposto una cosa da fare trascinandola su un altro giorno | drag & drop | ✅ |
| B7 | Spunto una cosa fatta e si vede subito | spunta ottimistica | ✅ |
| B8 | Aggiungo una cosa da fare su un giorno preciso | ＋ sul giorno | ✅ |
| B9 | Aggiungo una cosa da fare senza data | riquadro sotto | ✅ |
| B10 | Sposto una scadenza a domani in un clic | «domani» nel pannello | ✅ |
| B11 | Vedo cosa è in ritardo, una volta sola e in cima | «Adesso» | ✅ |
| B12 | Vedo le call che ho fatto e di cui manca la trascrizione | «Adesso» | ✅ |
| B13 | Apro un cliente e vedo cosa gli devo | «Gli devi» | ✅ |
| B14 | Aggiungo una cosa da fare direttamente dal cliente | idem | ✅ |
| B15 | So che call tocca adesso a quel cliente | prossima tappa calcolata | ✅ |
| B16 | Leggo la procedura di quella call senza cercarla | procedura collegata | ✅ |
| B17 | Copio il recap con i campi da riempire evidenziati | template | ✅ |
| B18 | Fisso la prossima call mentre sono ancora dentro la scheda | `call_programma` | ✅ |
| B19 | Carico il link Fathom e la trascrizione | `call_carica` | ✅ |
| B20 | Il sistema mi dice cosa ho coperto e cosa no | verifica | ✅ |
| B21 | Ricevo il messaggio di recap già compilato | verifica → `recap` | ✅ |
| B22 | Gli impegni che ho preso in call diventano cose da fare | `apriImpegni` | ✅ |
| B23 | Aggiorno sito, store, cartella, gruppo del cliente | «materiali» | ✅ |
| B24 | Vedo quante consulenze restano a un cliente | scheda | ✅ |
| B25 | Vedo quanto ho maturato questo mese, voce per voce | `/coach/compensi` | ✅ |
| B26 | So quante call mi mancano al Livello 2 | `/coach/compensi` | ✅ |
| B27 | Leggo il manuale senza che nessuno mi inviti | ruolo coach | ✅ |
| B28 | Cerco una parola nel manuale | ricerca | ✅ |
| B29 | Salto alla sezione che mi serve di una procedura lunga | indice della pagina | ✅ |
| B30 | Segno una procedura come letta | «l'ho letta» | ✅ |
| B31 | Non vedo gli studenti degli altri coach | `mieiStudenti` | ✅ |
| B32 | Non posso cambiare quante consulenze ha comprato un cliente | è il contratto | ✅ |
| B33 | Non posso valutare le mie call | scrive chi paga | ✅ |
| B34 | Non entro nel P&L, nello Studio, nella plancia | middleware | ✅ |
| B35 | Riapro una cosa che avevo chiuso per sbaglio | «fatte oggi» → riapri | ✅ |
| B36 | Vedo cosa ho chiuso oggi | «fatte oggi» in fondo all'agenda | ✅ |
| B37 | Programmo una call su una tappa di un altro percorso | rifiutato | ✅ |
| B38 | Vedo il percorso intero di un cliente, call per call | scheda | ✅ |

---

## Cosa manca, in ordine di quanto costa non averlo

1. **Il fascicolo del cliente** (A35) — oggi un coach nuovo trova le call ma
   deve ricostruirsi la storia. È la cosa che rende un cambio coach caro.
2. **I colloqui** (A33) e **le call di formazione** (A34) — stesso meccanismo
   delle call di delivery, altro contenuto.
3. **L'import dei clienti** (A37) — a mano si fa, in blocco no.

## Cosa ha trovato il controllo, e cosa è stato corretto

Dieci giri, in ordine:

1. **colonne che non esistono** — zero sull'area delivery e procedure: nessuna
   `.select()` che mente a runtime;
2. **coerenza dei dati** — due cose fuori posto: quattro call su tappe di un
   altro percorso, e un brand con tredici tappe e nessun percorso dichiarato.
   Entrambe corrette, e la seconda non può più succedere perché `seminaPercorso`
   dichiara il percorso insieme alle tappe;
3. **il menu delle tappe** del coach mostrava tutte le tappe del brand, non
   quelle del percorso di quel cliente;
4. **`verificaCall`** calcolava l'ordine sulla somma di due percorsi diversi:
   «hai saltato la (2)» era una frase detta a caso;
5. **la lettura di una trascrizione** poteva agganciare la call alla procedura
   di un altro percorso;
6. **i confini di pagina** — un coach su `/admin/delivery`, `/studio`,
   `/numeri` riceve 307; su `/coach` e `/procedure` 200;
7. **i confini delle rotte** — `/api/delivery` risponde «accesso limitato al
   delivery», `/api/kb` in scrittura «hai la sola lettura», senza sessione
   «sessione assente»;
8. **isolamento fra coach** — provato con un cliente vero di un altro coach:
   403 in scrittura, 404 sulla pagina (un 403 direbbe che quel cliente esiste);
9. **il guardiano del percorso** — provato in produzione: programmare una call
   su una tappa di un altro percorso viene rifiutato con il motivo scritto,
   una call senza tappa passa;
10. **le prove e la costruzione** — 103 + 55 + 38 + 25 + 8 prove verdi,
    `audit-tenant.py` a zero, build pulita.

## Come si rifà questo controllo

- `npx tsx dashboard/scripts/prova-delivery.ts` (103 prove) e
  `prova-kb.ts` (55): la matematica del percorso, dei compensi e delle
  procedure;
- `python3 scripts/audit-tenant.py`: deve restare a zero;
- `python3 scripts/audit-colonne.py` → la query generata: ogni riga che torna
  è una `.select()` che mente a runtime;
- le prove di confine si fanno con una sessione vera: un coach su
  `/admin/delivery` deve ricevere 307, su `/api/delivery` un rifiuto scritto.
