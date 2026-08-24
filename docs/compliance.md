# Compliance — la lista operativa

Checklist operativa di cosa il prodotto fa e deve fare per stare in regola.
Non è un parere legale: per gli obblighi formali (privacy policy, termini,
DPA con i clienti) serve un professionista — questa è la mappa di cosa
chiedergli e di cosa il codice già impone.

## Volti e persone (right of publicity)

- **Il consenso si chiede al carico, non dopo**: il flusso di benvenuto
  rifiuta la generazione senza la dichiarazione «ho i diritti su questa
  immagine» (server-side, non solo una spunta in pagina). Da estendere allo
  stesso modo al caricamento dei riferimenti avatar ordinario.
- Un avatar è il volto di una persona: si sposta/copia fra tenant solo con
  le regole di rimappatura già scritte (mai il volto di un cliente nelle
  generazioni di un altro — è la falla che la rimappatura esiste per evitare).

## Dati personali (GDPR)

- I dati identificativi degli ordini vengono **hashati SHA-256 server-side**
  per la Conversions API e mai salvati in chiaro (regola ferma di Track'em).
- Le foto caricate stanno nel bucket `studio` del progetto: per il diritto
  alla cancellazione, eliminare avatar e asset di un utente rimuove i file
  nostri (la guardia del cestino già esiste).
- Da fare (formale): privacy policy che dichiari i sub-processor (Supabase,
  Vercel, Anthropic, KIE, ElevenLabs, Whop) e il DPA per i clienti agency.

## Musica

- **Niente catalogo incluso di proposito**: la musica entra solo come
  traccia caricata dal cliente, con la responsabilità della licenza sua e
  dichiarata in interfaccia. Una traccia senza licenza in un'ad è un
  reclamo Meta e una richiesta di danni.

## Contenuto AI e piattaforme ads

- **Meta richiede la dichiarazione del contenuto generato** quando una
  persona realistica dice cose che non ha detto: le clip con avatar
  fotorealistici vanno pubblicate col flag «AI-generated» degli strumenti
  Meta. Va scritto nella tab Finale come promemoria di pubblicazione.
- Le promesse nel copy restano sotto la regola editoriale già scritta:
  visivo estremo + copy sobrio e verificabile. Claims sanitari o di
  guadagno («guarisce», «reddito garantito») sono rifiutati dalle policy
  ads prima ancora che dalla legge.

## Pagamenti e webhook

- Whop: firma HMAC sul corpo grezzo, timestamp anti-replay, dedup su
  `webhook-id` — già regole ferme. Senza segreto la rotta rifiuta tutto.
- Il saldo crediti è un libro mastro: gli storni sono righe negative, mai
  cancellazioni — è anche la forma giusta per una verifica contabile.

## Sicurezza del confine

- RLS su tutte le tabelle + viste con `security_invoker`, `anon` e
  `authenticated` senza permessi; audit `audit-tenant.py` a zero come
  vincolo di consegna. Le esenzioni sono dichiarate nel copione stesso.
