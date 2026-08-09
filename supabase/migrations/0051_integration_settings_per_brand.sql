-- Le integrazioni diventano per-brand.
--
-- integration_settings era l'ultima tabella senza colonna brand: le chiavi
-- (Shopify, Meta, KIE…) erano globali, cioè il punto esatto in cui due
-- tenant si sarebbero mescolati. Ora la PK è (brand, connector): ogni
-- account ha le SUE chiavi, e il codice filtra sempre per brand.
--
-- Rollback: ripristinare PK (connector) e drop column brand
--           (solo con un tenant solo).

alter table integration_settings add column if not exists brand text not null default 'onyx';
alter table integration_settings drop constraint integration_settings_pkey;
alter table integration_settings add constraint integration_settings_pkey primary key (brand, connector);
