#!/usr/bin/env python3
"""
Audit del confine fra tenant.

Cerca ogni query su una tabella che ha la colonna `brand` e segnala quelle che
non lo filtrano. Non è un test di sicurezza completo — è la rete che impedisce
alla prossima query scritta di fretta di leggere i dati di un altro cliente.

    python3 scripts/audit-tenant.py     (da qualunque cartella: trova dashboard/ da solo)

Le esenzioni sono dichiarate e sono tre famiglie: la plancia superadmin (che
aggrega tutti i tenant di proposito), le rotte di piattaforma (accesso, brand,
audit) e le due rotte pubbliche di Track'em, dove il brand arriva dal dominio
registrato perché una sessione non esiste.

Il risultato deve restare **zero**. Se diventa un numero da leggere a mano
smette di essere letto, e allora tanto valeva non averlo: per questo un INSERT
che costruisce le righe in una variabile viene risolto invece di essere elencato
come falso positivo, e per questo esiste l'esenzione dichiarata sulla riga —

    // audit-tenant: ok — <il motivo, per iscritto>

che spegne il controllo su QUELLA riga e obbliga a scrivere perché. Un file
intero fra gli ESENTI spegne il controllo su tutto: si usa solo quando è il
mestiere del file ad attraversare il confine.
"""
import pathlib, re, sys, json

# L'elenco viene dal database, non dalla memoria:
#   select distinct table_name from information_schema.columns
#   where table_schema='public' and column_name='brand';
# Rigenerarlo dopo ogni migration e' l'unico modo perche' questo controllo
# resti vero: una tabella nuova che non e' in elenco non viene mai segnalata,
# e un audit che tace sembra un audit che passa.

TABELLE = set("""account_members accounts ad_spend_daily agent_runs ai_budget ai_models ai_spend ai_usage audit_log bibbia_proposals
assistenza_messaggi v_ai_usage_daily audio_assets crediti_richieste voice_clones
studio_ambienti studio_coda studio_modelli studio_render_jobs v_coda_stato v_credit_bucket v_credit_funnel
v_costo_generazione v_costo_progetto v_costo_brand_mese
clip_accounts clip_moments clip_posts clip_projects clip_snapshots
ref_brands ref_ads ref_avvistamenti ref_letture v_ref_ad_longevita v_ref_brand_stato v_ref_angoli
kb_spazi kb_pagine kb_accessi kb_letture kb_visite kb_template
del_tappe del_coach del_contratti del_studenti del_call del_pagamenti del_trascrizioni del_integrazioni
del_pacchetti del_stadi del_assegnazioni del_bonus v_del_livello team_task
v_del_studente_stato v_del_compenso_mese v_del_copertura v_kb_attivita
bibbia_sections billing_coupons claude_keys cohort_config component_catalog cost_components
bibbia_versions cost_rules credit_ledger credit_orders daily_overrides hermes_config hermes_conversations
hermes_events hermes_knowledge hermes_messages hermes_plans hermes_runs hermes_tasks
ingestion_runs integration_settings manual_costs margin_targets mcp_keys meta_entities
meta_insights_daily orders widrop_events widrop_order_map premi_assegnati product_shots products recurring_costs referral_codes
studio_assets studio_avatars studio_folders studio_jobs studio_luoghi studio_projects studio_scenes
studio_montaggi studio_static_batches studio_static_items studio_style_proposte studio_styles tool_runs
trackem_attribution trackem_events trackem_sessions trackem_visitors widrop_order_map
wheel_prizes wheel_spins wheel_tickets whop_eventi
v_admin_account v_admin_problemi v_ads_daily v_ads_window v_ai_budget_today
v_ai_model_spend_today v_cod_collection_rate v_cpa_sensitivity v_cpa_target v_cpd_cohort_daily
v_cpd_cohort_monthly v_cpd_cohort_weekly v_credit_saldo v_daily_cod_status_value
v_daily_incassato v_daily_pnl v_monthly_pnl v_order_economics v_orders v_recurring_daily
v_source_freshness v_studio_project_spend v_today_pace v_trackem_accuracy
v_trackem_campaign_performance v_trackem_daily v_trackem_source_daily v_unit_economics
v_widrop_event_dates""".split())

# La plancia superadmin aggrega di proposito su tutti i tenant.
ESENTI = ("app/admin/", "lib/superadmin.ts", "lib/mercato.ts", "app/api/admin/",
          "app/api/mercato/", "app/api/brand/route.ts", "app/api/auth/route.ts",
          "app/api/io/route.ts", "lib/audit.ts", "app/api/trackem/collect",
          "app/api/trackem/script", "lib/graphify-map.ts",
          # La plancia della crescita e dei pagamenti aggrega tutti i tenant di
          # proposito. Le letture del CLIENTE stanno in `lib/invito.ts` e in
          # `lib/crediti.ts`, che restano sotto controllo.
          "lib/crescita.ts", "lib/pagamenti.ts",
          # L'utilizzo confronta i tenant fra loro: e' il suo mestiere. Sta qui
          # dichiarato e non passato per caso — le sue query nominano `brand`
          # nella select e l'audit le lascerebbe passare comunque, il che e'
          # peggio di un'esenzione scritta.
          "lib/utilizzo.ts",
          # La stanza delle spie: misure aggregate su tutti i tenant, di proposito.
          "lib/salute.ts",
          # Il costo per tipo di output si misura su TUTTE le generazioni della
          # piattaforma: e' la domanda «quanto costa fare una clip», che non ha
          # senso per un tenant solo. Vive nel superadmin, come le altre tre
          # stanze dei soldi, ed e' dichiarata qui per la stessa ragione delle
          # sopra: le sue query nominano `brand` nella select e l'audit le
          # lascerebbe passare comunque.
          "lib/costi.ts",
          # La plancia creativa mostra ads, avatar e bibbie di TUTTI i tenant:
          # e' la sua ragione d'essere, e vive solo nel superadmin. Dichiarata
          # qui perche' le sue query nominano `brand` nella select e l'audit le
          # lascerebbe passare comunque — che e' peggio di un'esenzione scritta.
          "lib/creativi.ts",
          # Il trasferimento fra tenant attraversa il confine per MESTIERE: la
          # sua ragione d'essere e' spostare un'ad dal cliente A al cliente B, e
          # per farlo deve leggere le righe di A stando in B. Le scritture di
          # questo file impongono il brand di destinazione dentro la riga
          # dell'insert (`brand: opts.a`, due volte) proprio perche' qui l'audit
          # non guarda.
          "lib/studio/trasferisci.ts",
          # Il webhook di Whop scrive l'evento PRIMA di sapere di chi e': il
          # brand si ricava dal contenuto, e se non si ricava resta da abbinare.
          "app/api/webhooks/whop/route.ts")

def brand_dal_client(path: pathlib.Path, righe: list[str]) -> list[tuple[int, str]]:
    """Il brand DICHIARATO dal browser, che è una preferenza e non un permesso.

    Il controllo principale è testuale: cerca la parola `brand` nella query.
    Una rotta che filtra `.eq("brand", body.brand)` la nomina — e passa. Ma
    quel filtro non è un confine: è il client che sceglie di che tenant
    parlare. È così che `/api/bibbia/save` e `/api/bibbia/lock` hanno lasciato
    riscrivere e SBLOCCARE le sezioni della Bibbia di chiunque, con l'audit a
    zero.

    Qui si cerca il pattern alla radice: un `brand` che nasce dal corpo della
    richiesta o dai parametri. Il brand vero viene da `brandAttivo()`, che lo
    verifica contro il biglietto firmato; quando una rotta deve davvero
    accettarne uno (lo switcher, la console) lo confronta con
    `brandConsentiti()` o con la proprietà — e allora la riga si dichiara.
    """
    trovate = []
    for i, r in enumerate(righe):
        if re.search(r'audit-tenant:\s*ok', "\n".join(righe[max(0, i - 3):i + 2])):
            continue
        # `brand` che nasce da body/params: assegnato, destrutturato o usato.
        if re.search(r'\b(?:const|let)\s+brand\s*=\s*[^;]*\b(?:body|b|params|searchParams|payload)\b\s*[.\[]', r) \
           or re.search(r'\.eq\("brand",\s*(?:String\()?\s*(?:body|b|params|searchParams|payload)\s*[.\[]', r) \
           or re.search(r'\bbrand\s*[:,][^;]*\}\s*=\s*(?:await\s+)?(?:body|req\.json)', r) \
           or re.search(r'\{\s*brand\s*[,}][^=]*\}\s*=\s*body\b', r):
            trovate.append((i + 1, r.strip()[:90]))
    return trovate


sospette = []
brand_client = []
# L'audit guarda dashboard/app e dashboard/lib, e li trova DA SOLO a partire
# dal proprio file: lanciato dalla root del repo cercava `app/` e `lib/`
# relativi alla cwd, e la root ha un `lib/` suo senza query — così stampava
# «query senza confine di tenant: 0» con exit 0 avendo guardato la cartella
# sbagliata. E' successo davvero: dieci query fuori confine sono passate per
# settimane dietro uno zero che non aveva letto una riga di app/. Da qui:
# la cartella la decide lo script, e il numero di file letti si stampa,
# perche' uno zero senza denominatore non e' un risultato.
import os
os.chdir(pathlib.Path(__file__).resolve().parent.parent / "dashboard")
FILE = sorted(list(pathlib.Path("app").rglob("*.ts")) + list(pathlib.Path("app").rglob("*.tsx"))
              + list(pathlib.Path("lib").rglob("*.ts")))
if len(FILE) < 50:
    print(f"audit-tenant: solo {len(FILE)} file in dashboard/app e dashboard/lib — qualcosa non torna", file=sys.stderr)
    sys.exit(2)

for p in FILE:
    rel = str(p)
    if any(rel.startswith(e) or e in rel for e in ESENTI):
        continue
    testo = p.read_text()
    righe = testo.split("\n")
    for n, riga in brand_dal_client(p, righe):
        brand_client.append((rel, n, riga))
    for i, r in enumerate(righe):
        for m in re.finditer(r'from\("([a-z_0-9]+)"\)', r):
            t = m.group(1)
            if t not in TABELLE:
                continue
            # La query intera. Tagliare al primo ';' sembrava sufficiente, e
            # invece nascondeva i casi che contano: in un INSERT che mappa piu'
            # righe il primo ';' cade DENTRO la callback, e il `brand:` che sta
            # due righe sotto non veniva mai visto. Risultato: quattro falsi
            # positivi stabili, e la tentazione di ignorare tutta la lista.
            #
            # Si segue invece il bilancio delle parentesi: la query finisce
            # dove si chiude quella aperta da `.from(`.
            #
            # Il bilancio da solo non bastava, e taceva sul caso piu' comune:
            # una query che sta TUTTA su una riga ha le parentesi gia' pari, il
            # flag `iniziato` non si accendeva mai e il blocco si allungava per
            # venti righe — pescando il `brand` di una query successiva e
            # dichiarando sicura una riga che non lo era. Un `insert(righe)` con
            # l'oggetto costruito sopra passava cosi', per caso.
            #
            # Si segue il primo `(`: da lì la query e' cominciata, e finisce dove
            # le parentesi si richiudono su un `;`.
            #
            # E il `;` da solo non bastava a chiuderla: dentro un
            # `Promise.all([...])` le query finiscono con una virgola, e il
            # blocco scivolava nella query SUCCESSIVA — prendendone il
            # `.eq("brand", ...)`. Così `agent_runs` letta senza brand nella
            # campanella passava per sicura. Una query finisce quando le
            # parentesi tornano pari E la riga dopo (saltando vuote e
            # commenti) non continua la catena con un `.`.
            blocco, aperte, visto = "", 0, False
            finestra = righe[i:i + 20]
            for j, r2 in enumerate(finestra):
                blocco += r2 + "\n"
                if "(" in r2:
                    visto = True
                aperte += r2.count("(") - r2.count(")")
                if visto and aperte <= 0:
                    dopo = next((x.strip() for x in finestra[j + 1:]
                                 if x.strip() and not x.strip().startswith("//")), "")
                    if ";" in r2 or not dopo.startswith("."):
                        break
            # Le righe che si scrivono altrove.
            #
            # `insert(righe)` non dice niente da solo: le colonne stanno nella
            # variabile, costruita venti righe sopra. Era la famiglia di falsi
            # positivi «da leggere a mano», ed erano nove — cioe' abbastanza per
            # smettere di leggerli, che e' il modo in cui un audit muore. Qui la
            # variabile viene RISOLTA: si cerca dove e' definita e si guarda se
            # quel corpo porta il brand.
            for arg in re.findall(r'\.(?:insert|upsert)\(\s*(?:\w+\(\s*)?([A-Za-z_$][\w$]*)', blocco):
                # Si guarda INDIETRO fino alla definizione, e si prende tutto
                # quello che sta in mezzo. Fermarsi al primo ';' non bastava: in
                # `const rows = tizio.map((a) => { const r = ...; return {...} })`
                # il primo ';' cade dentro la callback, prima del `brand:` che si
                # cerca — lo stesso inganno del bilancio delle parentesi, un
                # piano piu' sotto.
                dove = None
                for k in range(i, max(-1, i - 60), -1):
                    if re.search(r'(?:const|let|var)\s+' + re.escape(arg) + r'\b', righe[k]):
                        dove = k
                        break
                if dove is not None:
                    blocco += "\n".join(righe[dove:i])

            if "brand" in blocco:
                continue
            # Filtro per chiave primaria.
            #
            # «Una riga sola» NON vuol dire «una riga mia»: gli id sono
            # seriali, e un `.eq("id", body.id)` senza brand legge — o
            # cancella — la riga di un altro cliente mandando il suo numero.
            # Saltare ogni `.eq("id",` era la falla piu' grande di questo
            # audit, e ha lasciato passare sette rotte di Hermes: la proposta
            # di Bibbia di un altro tenant si leggeva e si approvava, il suo
            # task si cancellava.
            #
            # Il salto resta, ma solo quando l'id NON viene da fuori: nella
            # stragrande maggioranza dei casi arriva da una riga gia' letta
            # col brand (`sec.id`, `job.id`, `r.id`) ed e' legittimo. Se
            # invece arriva dal client — direttamente o attraverso una
            # variabile che ne discende — il brand va scritto.
            eq_id = re.search(r'\.eq\("id",\s*([^)]+?)\)', blocco)
            if eq_id:
                sorgente = eq_id.group(1)
                # una variabile semplice si risolve: si guarda dove nasce
                nudo = re.fullmatch(r'\s*(?:Number\(\s*)?([A-Za-z_$][\w$]*)\s*\)?\s*', sorgente)
                if nudo:
                    for k in range(i, max(-1, i - 60), -1):
                        if re.search(r'(?:const|let|var)\s+' + re.escape(nudo.group(1)) + r'\b', righe[k]):
                            sorgente += " " + righe[k]
                            break
                DA_FUORI = r'\b(?:body|b|args|input|payload|params|searchParams)\b\s*[.\[]'
                if not re.search(DA_FUORI, sorgente):
                    continue
            # Un'esenzione DICHIARATA sulla riga, col suo perche'.
            #
            # Esiste perche' un caso legittimo c'e' davvero: il collettore del
            # fornitore cerca un job per l'id del provider e non ha un brand da
            # cui filtrare — un webhook non porta cookie, ed e' il job a dire di
            # chi e'. Metterlo fra i file esenti avrebbe spento il controllo su
            # tutto il file; un commento sulla riga lo spegne su quella riga e
            # obbliga a scrivere il motivo. Una regola scritta vale piu' di un
            # audit che tace per caso.
            if re.search(r'audit-tenant:\s*ok\s*—\s*\S', "\n".join(righe[max(0, i - 3):i + 2])):
                continue
            sospette.append((rel, i + 1, t, r.strip()[:80]))

print(f"file letti: {len(FILE)} · query senza confine di tenant: {len(sospette)}\n")
for rel, n, t, riga in sospette:
    print(f"  {rel}:{n}  [{t}]  {riga}")

print(f"\nbrand preso dal client (non e' un confine): {len(brand_client)}\n")
for rel, n, riga in brand_client:
    print(f"  {rel}:{n}  {riga}")

if sospette or brand_client:
    sys.exit(1)
