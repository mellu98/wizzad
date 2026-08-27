-- Da dove comincia il percorso di questo studente.
--
-- Il caso vero: una persona entra dopo aver già fatto l'onboarding altrove,
-- oppure arriva da un pacchetto precedente e riparte a metà. Senza questa
-- colonna il sistema calcola la prossima tappa dalle call registrate, e per
-- chi non ne ha ancora nessuna la risposta è sempre «(0) Onboarding» — che
-- per quello studente è una call già fatta, e il coach la rifarebbe.
--
-- È il codice della tappa (`del_tappe.codice`), non un id: i codici sono la
-- mappa del percorso e restano quelli anche se la mappa viene riseminata.
-- Vuoto significa «dall'inizio», che resta il caso normale.
alter table del_studenti add column if not exists tappa_iniziale text;

comment on column del_studenti.tappa_iniziale is
  'Codice della tappa da cui parte il percorso. Vuoto = dall''inizio.';
