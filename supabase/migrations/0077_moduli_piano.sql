-- Cosa comprende ogni piano, per moduli.
--
-- La colonna `moduli` esisteva vuota, e vuota mentiva: tutti vedevano tutto.
-- Quattro moduli, quattro confini:
--
--   studio   → fabbrica creativa, tools, Bibbia, integrazioni AI
--   numeri   → P&L, ordini, consegne COD, Track'em, dashboard
--   hermes   → l'agente, i task, il dock in basso a destra
--   commerce → integrazioni Shopify, Meta, WiDrop
--
-- Hermes e' un ADDON: chi ha solo lo Studio non deve nemmeno vederlo.
-- E chi ha solo lo Studio non ha niente da farsene di Shopify o della
-- logistica: mostrargliele non e' generosita', e' rumore che confonde.
--
-- Rollback: update billing_plans set moduli = '{}';

update billing_plans set moduli = '{studio,numeri,hermes,commerce}' where slug in ('pro', 'beta');
update billing_plans set moduli = '{studio}' where slug in ('ads_ai', 'dev');
