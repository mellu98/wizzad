-- ============================================================
-- Bibbia editabile da dashboard (sistema Hermes)
--
-- I file markdown in hermes/bibbia/<brand>/ restano il mirror nel repo;
-- la fonte EDITABILE è questa tabella: il CEO scrive dalla dashboard,
-- gli agenti Hermes leggono da qui. locked=true replica il flag lock
-- del template: modificabile SOLO dal CEO via dashboard, mai da agenti.
-- Additiva: nessun oggetto esistente toccato.
-- Rollback: drop table bibbia_sections;
-- ============================================================

create table bibbia_sections (
  id            bigint generated always as identity primary key,
  brand         text not null references brands(id),
  section_group text not null,   -- es. '01-product'
  path          text not null,   -- es. '01-product/fonte-prodotto'
  title         text not null,
  hint          text,            -- cosa inserire (guida per il CEO)
  locked        boolean not null default false,
  content       text not null default '',
  updated_at    timestamptz not null default now(),
  constraint bibbia_sections_uq unique (brand, path)
);

create index bibbia_sections_group_idx on bibbia_sections (brand, section_group);
alter table bibbia_sections enable row level security;

insert into bibbia_sections (brand, section_group, path, title, hint, locked) values
('onyx','00-brand-core','00-brand-core/brand-core','Brand core','Cosa è ONYX, cosa NON è, posizionamento, tono di voce, promessa centrale.',true),
('onyx','01-product','01-product/fonte-prodotto','Fonte prodotto','Fornitore/produttore, COGS unitario, MOQ, tempi di riordino, inbound verso WiDrop.',false),
('onyx','01-product','01-product/caratteristiche','Caratteristiche','Specifiche tecniche: materiali, misure, varianti, certificazioni.',false),
('onyx','01-product','01-product/benefici','Benefici','Benefici percepiti dal cliente, promesse sostenibili con prova.',false),
('onyx','02-avatar','02-avatar/avatar','Avatar','Chi compra: età, contesto, situazione familiare, giornata tipo, dove passa il tempo online.',false),
('onyx','02-avatar','02-avatar/pain-points','Pain points','Dolori e frustrazioni concrete, trigger d''acquisto, obiezioni ricorrenti.',false),
('onyx','02-avatar','02-avatar/gap-emotivo','Gap emotivo','Distanza tra stato attuale e desiderato: come si sente ora vs come vuole sentirsi.',false),
('onyx','03-competitor','03-competitor/analisi-competitor','Analisi competitor','Schede competitor: offerta, prezzi, angle, funnel, segnali di forza.',false),
('onyx','03-competitor','03-competitor/mercato-trend','Mercato e trend','Dimensione mercato, stagionalità, trend in crescita/calo.',false),
('onyx','03-competitor','03-competitor/monitoraggio','Monitoraggio','Baseline e delta dei monitoraggi ads (aggiornata da Hermes).',false),
('onyx','04-strategia','04-strategia/angle','Angle','Angle attivi e testati, con esito (winner/loser) e note.',false),
('onyx','04-strategia','04-strategia/ads','Ads','Strategia advertising: struttura campagne, formati, budget di test.',false),
('onyx','04-strategia','04-strategia/funnel','Funnel','Struttura funnel: ad → prelander → landing → checkout COD; varianti attive.',false),
('onyx','04-strategia','04-strategia/landing','Landing','Principi e struttura delle landing che funzionano per il brand.',false),
('onyx','05-art-direction','05-art-direction/regole','Regole visive','Palette, font, stile foto/video, elementi obbligatori nelle creatività.',true),
('onyx','05-art-direction','05-art-direction/cosa-non-fare','Cosa non fare','Divieti espliciti: visual, claim, toni, riferimenti da evitare SEMPRE.',true),
('onyx','05-art-direction','05-art-direction/compliance','Compliance','Vincoli legali e policy Meta: claim salute vietati, disclaimers necessari.',true),
('onyx','06-base-dati','06-base-dati/dati-canonici','Dati canonici','Numeri ufficiali: prezzi, bundle, garanzia, KPI target (CPD max, delivery rate min).',true),
('onyx','06-base-dati','06-base-dati/decisioni','Decisioni','Registro decisioni prese e loro perché (append-only).',true),
('onyx','06-base-dati','06-base-dati/lezioni','Lezioni','Lezioni apprese dai test e dai cicli (aggiornata da Hermes).',false);
