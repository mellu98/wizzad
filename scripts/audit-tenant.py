#!/usr/bin/env python3
"""
Audit del confine fra tenant.

Cerca ogni query su una tabella che ha la colonna `brand` e segnala quelle che
non lo filtrano. Non è un test di sicurezza completo — è la rete che impedisce
alla prossima query scritta di fretta di leggere i dati di un altro cliente.

    python3 scripts/audit-tenant.py     (dalla cartella dashboard/)

Le esenzioni sono dichiarate e sono tre famiglie: la plancia superadmin (che
aggrega tutti i tenant di proposito), le rotte di piattaforma (accesso, brand,
audit) e le due rotte pubbliche di Track'em, dove il brand arriva dal dominio
registrato perché una sessione non esiste.

Falsi positivi noti: gli INSERT che portano `brand` dentro l'oggetto mappato
su più righe. Vanno letti a mano — sono pochi e restano stabili.
"""
import pathlib, re, sys, json

TABELLE = set("""accounts ad_spend_daily agent_runs ai_budget ai_models ai_spend audit_log
bibbia_proposals bibbia_sections claude_keys cohort_config component_catalog cost_components
cost_rules daily_overrides hermes_config hermes_conversations hermes_events hermes_knowledge
hermes_messages hermes_plans hermes_runs hermes_tasks ingestion_runs integration_settings
manual_costs margin_targets mcp_keys meta_entities meta_insights_daily orders product_shots
products recurring_costs studio_assets studio_avatars studio_folders studio_jobs studio_projects
studio_scenes tool_runs trackem_attribution trackem_events trackem_sessions trackem_visitors
widrop_order_map v_admin_account v_admin_problemi v_ads_daily v_ads_window v_ai_budget_today
v_ai_model_spend_today v_cod_collection_rate v_cpa_sensitivity v_cpa_target v_cpd_cohort_daily
v_cpd_cohort_monthly v_cpd_cohort_weekly v_daily_cod_status_value v_daily_incassato v_daily_pnl
v_monthly_pnl v_order_economics v_orders v_recurring_daily v_source_freshness
v_studio_project_spend v_today_pace v_trackem_accuracy v_trackem_campaign_performance
v_trackem_daily v_trackem_source_daily v_unit_economics v_widrop_event_dates""".split())

# La plancia superadmin aggrega di proposito su tutti i tenant.
ESENTI = ("app/admin/", "lib/superadmin.ts", "lib/mercato.ts", "app/api/admin/",
          "app/api/mercato/", "app/api/brand/route.ts", "app/api/auth/route.ts",
          "app/api/io/route.ts", "lib/audit.ts", "app/api/trackem/collect",
          "app/api/trackem/script", "lib/graphify-map.ts")

sospette = []
for p in sorted(list(pathlib.Path("app").rglob("*.ts")) + list(pathlib.Path("app").rglob("*.tsx"))
                + list(pathlib.Path("lib").rglob("*.ts"))):
    rel = str(p)
    if any(rel.startswith(e) or e in rel for e in ESENTI):
        continue
    testo = p.read_text()
    righe = testo.split("\n")
    for i, r in enumerate(righe):
        for m in re.finditer(r'from\("([a-z_0-9]+)"\)', r):
            t = m.group(1)
            if t not in TABELLE:
                continue
            # la query intera: fino al primo ';' entro 14 righe
            blocco = "\n".join(righe[i:i+14])
            blocco = blocco.split(";")[0]
            if "brand" in blocco:
                continue
            # filtro per chiave primaria: già ristretto a una riga specifica
            if re.search(r'\.eq\("id",', blocco):
                continue
            sospette.append((rel, i + 1, t, r.strip()[:80]))

print(f"query senza confine di tenant: {len(sospette)}\n")
for rel, n, t, riga in sospette:
    print(f"  {rel}:{n}  [{t}]  {riga}")
