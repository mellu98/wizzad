# Collegare le campagne Meta alle ads dello Studio

Stato: **il filo è teso, il collegamento no.** Questo documento dice cosa esiste già, cosa manca, e le regole che la fase dopo deve rispettare.

## L'obiettivo

Un'ad fatta nello Studio va su Meta. Da lì Jarvis deve:

1. sapere quali inserzioni sono quell'ad;
2. leggerne i numeri;
3. dire cosa migliorare, con la leva giusta (apertura, landing, pubblico, qualità del lead);
4. proporre la variante che corregge, e crearla se il CEO dice sì.

## Cosa esiste già

| pezzo | dove | cosa fa |
|---|---|---|
| il filo | `lib/studio/meta-legame.ts` (puro, `scripts/prova-meta-legame.ts`) | «J66 · …» nel nome dell'inserzione = ad 66. `legamiProgetti()` raccoglie le inserzioni per progetto dalle righe di `meta_entities` |
| il nome da dare | tab **Finale** di ogni ad | il riquadro «Il nome da dare all'inserzione su Meta» con il bottone per copiarlo |
| anagrafica e numeri | `lib/ads/meta-sync.ts` → `meta_entities`, `meta_insights_daily` | idempotente su `(brand, date, ad_id)` |
| il verdetto | `lib/ads/verdict.ts` (puro) | `attesa / scala / tieni / modifica / stacca` con la leva diagnostica sulla mediana del brand |
| la variante | `lib/studio/variante.ts` + `/api/studio/variante` | riscrive l'ad riusando le clip (bande uguale / ritocco / cambiata), col conto prima di spendere |

Perché il nome e non un id salvato sul progetto: un'ad diventa più inserzioni (formati, pubblici, copie per il test) e Meta crea gli id solo dopo il caricamento. Il nome viaggia con ogni copia e `meta_entities` lo salva già. **Le ads caricate senza il tag restano da legare a mano: questo non si recupera dopo.**

## Cosa manca

1. **Riaprire il ramo commerce.** Oggi Meta è fuori perimetro (`lib/perimetro.ts`, `FUORI`): serve `JARVIS_SEZIONI_COMPLETE=1` e il connettore Meta del brand.
2. **La vista per progetto.** Una view `v_ads_progetto` che unisce `meta_insights_daily` alle inserzioni legate (il legame si calcola, non si scrive: `legamiProgetti()` o la stessa regex in SQL).
3. **Il pannello nell'ad.** Una tab «In onda» nel progetto: inserzioni legate, CPA reale contro soglia, il verdetto di `verdict.ts` con la sua probabilità di errore scritta accanto.
4. **Il consiglio che diventa variante.** Dalla leva del verdetto alla variante:
   - CTR basso → apertura: variante con un gancio nuovo dal banco angoli (`04-strategia/angle`, famiglia diversa da quella in onda);
   - CVR basso → non è l'ad: si dice «landing», non si crea niente;
   - CPM alto → pubblico: non è l'ad;
   - consegna sotto la media → qualità del lead: la promessa è troppo forte, variante più sobria.

## Regole che la fase dopo deve rispettare

- **Il verdetto non si scrive in tabella**: si ricalcola (CLAUDE.md, Control Tower). Un verdetto salvato è un verdetto scaduto.
- **Proporre, non applicare.** La variante si crea come oggi: piano a costo zero, poi la conferma del CEO; immagini e clip non partono da sole. Un sistema che spende da solo su un segnale statistico debole è il modo più rapido di bruciare budget.
- **Un match per nome non è una prova di quale creatività abbia portato l'ordine**: lega l'inserzione all'ad, non l'ordine all'ad. L'attribuzione degli ordini resta quella di Track'em (`matched_by`).
- **Pochi dati, nessun consiglio.** Sotto la spesa che serve al verdetto (`k × CPA_target`), la risposta è «attesa», non un'opinione.
