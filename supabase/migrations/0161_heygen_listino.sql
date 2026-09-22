-- Il prezzo del credito HeyGen, versionato come quello di KIE.
--
-- Le TARIFFE (quanti crediti consuma un secondo di video, motore per motore)
-- stanno nel codice, in `lib/studio/heygen-costo.ts`: sono il prodotto del
-- fornitore, non denaro. Il PREZZO di un credito è denaro, cambia nel tempo, e
-- va versionato — con un solo numero il costo di marzo cambierebbe ad agosto.
--
-- Fonte: tabella tariffe enterprise di HeyGen (developers.heygen.com, letta il
-- 22/09/2026), dove un credito vale 0,50 $. Il pay-as-you-go dell'API costa lo
-- stesso: Avatar V è pubblicato a «0,05 $ al secondo — 3 $ al minuto», che è
-- esattamente 0,1 crediti/s × 0,50 $.
--
-- Cambio 1,10 come per KIE: viene dal catalogo manuale del superadmin e non da
-- un tasso live, perché un costo che si muove col mercato non è verificabile
-- contro una fattura.
--
-- Applicazione: `supabase db push` o incolla in SQL editor. Già applicata in
-- produzione il 22/09/2026.
-- Rollback: delete from listino_fornitori where fornitore = 'heygen' and valid_from = '2026-09-22';

insert into listino_fornitori (fornitore, unita, prezzo_eur, valid_from, nota)
values (
  'heygen', 'credito', 0.45454545, '2026-09-22',
  'Tariffa ufficiale HeyGen: 1 credito = 0,50 $. Cambio 1,10 come per KIE.'
)
on conflict do nothing;
