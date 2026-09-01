-- `billing_plans.tetto_ai` diventa settimanale, come il tetto che applica.
--
-- Prima era giornaliero, e il conto non tornava con il rubinetto: il piano A
-- eroga 15 € la prima settimana e 5 nelle altre, e il tetto ne permetteva 15
-- al giorno — cioè 105 alla settimana. Il tetto non mordeva mai: l'unico
-- limite vero era il pool, e il numero scritto sul piano non faceva niente.
--
-- La conversione è la stessa della 0142 sui brand: per sette. Alzarlo o
-- abbassarlo è una decisione del CEO, non di una migration.
update billing_plans
   set tetto_ai = round(tetto_ai * 7, 2)
 where tetto_ai is not null and tetto_ai > 0;

comment on column billing_plans.tetto_ai is
  'Tetto di spesa AI SETTIMANALE del piano, in euro. Fino alla 0143 era giornaliero.';
