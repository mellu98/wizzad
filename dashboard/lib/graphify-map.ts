export type GraphAreaId =
  | "mission"
  | "agents"
  | "planning"
  | "finance"
  | "commerce"
  | "fulfillment"
  | "marketing"
  | "integrations"
  | "data"
  | "knowledge"
  | "system";

export type GraphArea = {
  id: GraphAreaId;
  label: string;
  color: string;
  x: number;
  y: number;
};

export type GraphNode = {
  id: string;
  label: string;
  area: GraphAreaId;
  x: number;
  y: number;
  degree: number;
  sourceFile: string;
  sourceLocation: string;
  confidence: "EXTRACTED";
};

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  relation: string;
  confidence: string;
};

export type GraphifyMap = {
  snapshot: {
    nodes: number;
    edges: number;
    communities: number;
    generatedFrom: string;
  };
  areas: GraphArea[];
  nodes: GraphNode[];
  edges: GraphEdge[];
};

/**
 * Projection generated from Graphify's extracted graph.
 * Every displayed edge comes from graphify-out/graph.json; no inferred links are added.
 */
export const GRAPHIFY_MAP: GraphifyMap = {
  "snapshot": {
    "nodes": 426,
    "edges": 643,
    "communities": 36,
    "generatedFrom": "graphify-out/graph.json"
  },
  "areas": [
    {
      "id": "mission",
      "label": "Mission Control",
      "color": "#b8a7ff",
      "x": 500,
      "y": 330
    },
    {
      "id": "agents",
      "label": "Agenti AI",
      "color": "#80f7ff",
      "x": 500,
      "y": 105
    },
    {
      "id": "planning",
      "label": "Piano & Simulazione",
      "color": "#ffca7a",
      "x": 290,
      "y": 135
    },
    {
      "id": "finance",
      "label": "Finance",
      "color": "#8dffbd",
      "x": 710,
      "y": 145
    },
    {
      "id": "commerce",
      "label": "Vendite & Ordini",
      "color": "#77a8ff",
      "x": 150,
      "y": 300
    },
    {
      "id": "fulfillment",
      "label": "Fulfillment",
      "color": "#ff8fa3",
      "x": 190,
      "y": 520
    },
    {
      "id": "marketing",
      "label": "Marketing",
      "color": "#ff79cf",
      "x": 850,
      "y": 300
    },
    {
      "id": "integrations",
      "label": "Integrazioni",
      "color": "#b29cff",
      "x": 820,
      "y": 520
    },
    {
      "id": "data",
      "label": "Data Layer",
      "color": "#64e6c2",
      "x": 500,
      "y": 575
    },
    {
      "id": "knowledge",
      "label": "Knowledge",
      "color": "#e9e3ff",
      "x": 500,
      "y": 235
    },
    {
      "id": "system",
      "label": "Sistema",
      "color": "#8f96b3",
      "x": 500,
      "y": 430
    }
  ],
  "nodes": [
    {
      "id": "dashboard_app_page",
      "label": "Dashboard",
      "area": "mission",
      "x": 500,
      "y": 330,
      "degree": 29,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_home",
      "label": "Home()",
      "area": "mission",
      "x": 515,
      "y": 249,
      "degree": 11,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L114",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_fmt",
      "label": "fmt()",
      "area": "mission",
      "x": 577,
      "y": 302,
      "degree": 4,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L42",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_n",
      "label": "n()",
      "area": "mission",
      "x": 563,
      "y": 383,
      "degree": 4,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L41",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_netcell",
      "label": "NetCell()",
      "area": "mission",
      "x": 485,
      "y": 411,
      "degree": 3,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L109",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_currentmonthstart",
      "label": "currentMonthStart()",
      "area": "mission",
      "x": 423,
      "y": 358,
      "degree": 2,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L59",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_page_daylabel",
      "label": "dayLabel()",
      "area": "mission",
      "x": 437,
      "y": 277,
      "degree": 2,
      "sourceFile": "dashboard/app/page.tsx",
      "sourceLocation": "L51",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_agenti_page",
      "label": "Agenti (legacy)",
      "area": "agents",
      "x": 500,
      "y": 105,
      "degree": 12,
      "sourceFile": "dashboard/app/agenti/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_agents_analyst_route",
      "label": "API · agente analista",
      "area": "agents",
      "x": 515,
      "y": 24,
      "degree": 10,
      "sourceFile": "dashboard/app/api/agents/analyst/route.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_agentspanel",
      "label": "AgentsPanel",
      "area": "agents",
      "x": 577,
      "y": 77,
      "degree": 6,
      "sourceFile": "dashboard/components/AgentsPanel.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "docs_agenti_jarvis_architettura_agenti_ai",
      "label": "wizzadd.ai — Architettura agenti AI",
      "area": "agents",
      "x": 563,
      "y": 158,
      "degree": 6,
      "sourceFile": "docs/AGENTI.md",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_agents_analyst_route_post",
      "label": "POST()",
      "area": "agents",
      "x": 485,
      "y": 186,
      "degree": 5,
      "sourceFile": "dashboard/app/api/agents/analyst/route.ts",
      "sourceLocation": "L96",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_agents_analyst_route_buildcontext",
      "label": "buildContext()",
      "area": "agents",
      "x": 423,
      "y": 133,
      "degree": 4,
      "sourceFile": "dashboard/app/api/agents/analyst/route.ts",
      "sourceLocation": "L20",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_agenti_page_agenti",
      "label": "Agenti()",
      "area": "agents",
      "x": 437,
      "y": 52,
      "degree": 3,
      "sourceFile": "dashboard/app/agenti/page.tsx",
      "sourceLocation": "L70",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page",
      "label": "Simulatore (alias)",
      "area": "planning",
      "x": 290,
      "y": 135,
      "degree": 14,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_simulatore",
      "label": "Simulatore()",
      "area": "planning",
      "x": 305,
      "y": 54,
      "degree": 6,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L389",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_eur",
      "label": "eur()",
      "area": "planning",
      "x": 367,
      "y": 107,
      "degree": 3,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L14",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_fmt",
      "label": "fmt()",
      "area": "planning",
      "x": 353,
      "y": 188,
      "degree": 3,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L12",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_draw",
      "label": "draw()",
      "area": "planning",
      "x": 275,
      "y": 216,
      "degree": 2,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L278",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_readparams",
      "label": "readParams()",
      "area": "planning",
      "x": 213,
      "y": 163,
      "degree": 2,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L256",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_simulatore_page_simulate",
      "label": "simulate()",
      "area": "planning",
      "x": 227,
      "y": 82,
      "degree": 2,
      "sourceFile": "dashboard/app/simulatore/page.tsx",
      "sourceLocation": "L41",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_costsmanager",
      "label": "CostsManager",
      "area": "finance",
      "x": 710,
      "y": 145,
      "degree": 5,
      "sourceFile": "dashboard/components/CostsManager.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_costs_route",
      "label": "API · Costs",
      "area": "finance",
      "x": 725,
      "y": 64,
      "degree": 4,
      "sourceFile": "dashboard/app/api/costs/route.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "docs_metrics_spec_3_il_lag_logistico_due_famiglie_di_cpd",
      "label": "3. Il lag logistico → due famig…",
      "area": "finance",
      "x": 787,
      "y": 117,
      "degree": 3,
      "sourceFile": "docs/metrics-spec.md",
      "sourceLocation": "L84",
      "confidence": "EXTRACTED"
    },
    {
      "id": "docs_metrics_spec_4_definizioni_cpd_denominatore_consegne_della_coorte",
      "label": "4. Definizioni CPD (denominator…",
      "area": "finance",
      "x": 773,
      "y": 198,
      "degree": 3,
      "sourceFile": "docs/metrics-spec.md",
      "sourceLocation": "L127",
      "confidence": "EXTRACTED"
    },
    {
      "id": "docs_metrics_spec_3_2_acquisition_cohort_cpd_metrica_principale_di_redditività",
      "label": "3.2 Acquisition Cohort CPD (met…",
      "area": "finance",
      "x": 695,
      "y": 226,
      "degree": 2,
      "sourceFile": "docs/metrics-spec.md",
      "sourceLocation": "L95",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_costsmanager_costsmanager",
      "label": "CostsManager()",
      "area": "finance",
      "x": 633,
      "y": 173,
      "degree": 2,
      "sourceFile": "dashboard/components/CostsManager.tsx",
      "sourceLocation": "L26",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_costs_route_post",
      "label": "POST()",
      "area": "finance",
      "x": 647,
      "y": 92,
      "degree": 2,
      "sourceFile": "dashboard/app/api/costs/route.ts",
      "sourceLocation": "L25",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_ordini_page",
      "label": "Ordini (alias)",
      "area": "commerce",
      "x": 150,
      "y": 300,
      "degree": 12,
      "sourceFile": "dashboard/app/ordini/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_ordini_page_ordini",
      "label": "Ordini()",
      "area": "commerce",
      "x": 165,
      "y": 219,
      "degree": 6,
      "sourceFile": "dashboard/app/ordini/page.tsx",
      "sourceLocation": "L50",
      "confidence": "EXTRACTED"
    },
    {
      "id": "ingest_shopify_maporder",
      "label": "mapOrder()",
      "area": "commerce",
      "x": 227,
      "y": 272,
      "degree": 4,
      "sourceFile": "ingest/shopify.ts",
      "sourceLocation": "L95",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_ordini_page_fmt",
      "label": "fmt()",
      "area": "commerce",
      "x": 213,
      "y": 353,
      "degree": 3,
      "sourceFile": "dashboard/app/ordini/page.tsx",
      "sourceLocation": "L10",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_ordini_page_n",
      "label": "n()",
      "area": "commerce",
      "x": 135,
      "y": 381,
      "degree": 3,
      "sourceFile": "dashboard/app/ordini/page.tsx",
      "sourceLocation": "L9",
      "confidence": "EXTRACTED"
    },
    {
      "id": "lib_shopify_map_orderitem",
      "label": "OrderItem",
      "area": "commerce",
      "x": 73,
      "y": 328,
      "degree": 2,
      "sourceFile": "lib/shopify-map.ts",
      "sourceLocation": "L5",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_ordini_page_daylabel",
      "label": "dayLabel()",
      "area": "commerce",
      "x": 87,
      "y": 247,
      "degree": 2,
      "sourceFile": "dashboard/app/ordini/page.tsx",
      "sourceLocation": "L42",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_shipmentchart",
      "label": "ShipmentChart",
      "area": "fulfillment",
      "x": 190,
      "y": 520,
      "degree": 8,
      "sourceFile": "dashboard/components/ShipmentChart.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_shipmentchart_shipmentchart",
      "label": "ShipmentChart()",
      "area": "fulfillment",
      "x": 205,
      "y": 439,
      "degree": 4,
      "sourceFile": "dashboard/components/ShipmentChart.tsx",
      "sourceLocation": "L38",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_shipmentchart_segments",
      "label": "SEGMENTS",
      "area": "fulfillment",
      "x": 267,
      "y": 492,
      "degree": 2,
      "sourceFile": "dashboard/components/ShipmentChart.tsx",
      "sourceLocation": "L16",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_shipmentchart_dayshort",
      "label": "dayShort()",
      "area": "fulfillment",
      "x": 253,
      "y": 573,
      "degree": 2,
      "sourceFile": "dashboard/components/ShipmentChart.tsx",
      "sourceLocation": "L28",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_shipmentchart_nicemax",
      "label": "niceMax()",
      "area": "fulfillment",
      "x": 175,
      "y": 601,
      "degree": 2,
      "sourceFile": "dashboard/components/ShipmentChart.tsx",
      "sourceLocation": "L32",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_integrazioni_meta_page",
      "label": "Integrazione Meta",
      "area": "marketing",
      "x": 850,
      "y": 300,
      "degree": 8,
      "sourceFile": "dashboard/app/integrazioni/meta/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "ingest_meta",
      "label": "meta",
      "area": "marketing",
      "x": 865,
      "y": 219,
      "degree": 7,
      "sourceFile": "ingest/meta.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_integrazioni_meta_page_metapage",
      "label": "MetaPage()",
      "area": "marketing",
      "x": 927,
      "y": 272,
      "degree": 5,
      "sourceFile": "dashboard/app/integrazioni/meta/page.tsx",
      "sourceLocation": "L14",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_meta_backfill_route",
      "label": "API · Backfill",
      "area": "marketing",
      "x": 913,
      "y": 353,
      "degree": 5,
      "sourceFile": "dashboard/app/api/meta/backfill/route.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_sync_syncmeta",
      "label": "syncMeta()",
      "area": "marketing",
      "x": 835,
      "y": 381,
      "degree": 5,
      "sourceFile": "dashboard/lib/sync.ts",
      "sourceLocation": "L128",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_meta_backfill_route_post",
      "label": "POST()",
      "area": "marketing",
      "x": 773,
      "y": 328,
      "degree": 3,
      "sourceFile": "dashboard/app/api/meta/backfill/route.ts",
      "sourceLocation": "L15",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_integrazioni_meta_page_fmt",
      "label": "fmt()",
      "area": "marketing",
      "x": 787,
      "y": 247,
      "degree": 3,
      "sourceFile": "dashboard/app/integrazioni/meta/page.tsx",
      "sourceLocation": "L8",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_integrations",
      "label": "lib · integrations",
      "area": "integrations",
      "x": 820,
      "y": 520,
      "degree": 23,
      "sourceFile": "dashboard/lib/integrations.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_integrations_resolvecreds",
      "label": "resolveCreds()",
      "area": "integrations",
      "x": 835,
      "y": 439,
      "degree": 17,
      "sourceFile": "dashboard/lib/integrations.ts",
      "sourceLocation": "L192",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_integrations_route",
      "label": "API · Integrations",
      "area": "integrations",
      "x": 897,
      "y": 492,
      "degree": 15,
      "sourceFile": "dashboard/app/api/integrations/route.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "ingest_shopify",
      "label": "shopify",
      "area": "integrations",
      "x": 883,
      "y": 573,
      "degree": 15,
      "sourceFile": "ingest/shopify.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "supabase_functions_widrop_webhook_index",
      "label": "index",
      "area": "integrations",
      "x": 805,
      "y": 601,
      "degree": 13,
      "sourceFile": "supabase/functions/widrop-webhook/index.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_sync",
      "label": "lib · sync",
      "area": "integrations",
      "x": 743,
      "y": 548,
      "degree": 11,
      "sourceFile": "dashboard/lib/sync.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_integrazioni_shopify_page",
      "label": "Integrazione Shopify",
      "area": "integrations",
      "x": 757,
      "y": 467,
      "degree": 10,
      "sourceFile": "dashboard/app/integrazioni/shopify/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_supabase_getserversupabase",
      "label": "getServerSupabase()",
      "area": "data",
      "x": 500,
      "y": 575,
      "degree": 53,
      "sourceFile": "dashboard/lib/supabase.ts",
      "sourceLocation": "L5",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_supabase",
      "label": "lib · supabase",
      "area": "data",
      "x": 515,
      "y": 494,
      "degree": 24,
      "sourceFile": "dashboard/lib/supabase.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_integrazioni_page",
      "label": "Integrazioni",
      "area": "system",
      "x": 500,
      "y": 430,
      "degree": 17,
      "sourceFile": "dashboard/app/integrazioni/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_tsconfig_compileroptions",
      "label": "compilerOptions",
      "area": "system",
      "x": 515,
      "y": 349,
      "degree": 16,
      "sourceFile": "dashboard/tsconfig.json",
      "sourceLocation": "L2",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_sidebar",
      "label": "Sidebar",
      "area": "system",
      "x": 577,
      "y": 402,
      "degree": 15,
      "sourceFile": "dashboard/components/Sidebar.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_components_daterangepicker",
      "label": "DateRangePicker",
      "area": "system",
      "x": 563,
      "y": 483,
      "degree": 14,
      "sourceFile": "dashboard/components/DateRangePicker.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_lib_alerts",
      "label": "lib · alerts",
      "area": "system",
      "x": 485,
      "y": 511,
      "degree": 14,
      "sourceFile": "dashboard/lib/alerts.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_analisi_page",
      "label": "P&L (alias)",
      "area": "system",
      "x": 423,
      "y": 458,
      "degree": 14,
      "sourceFile": "dashboard/app/analisi/page.tsx",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    },
    {
      "id": "dashboard_app_api_widrop_import_route",
      "label": "API · import WiDrop",
      "area": "system",
      "x": 437,
      "y": 377,
      "degree": 11,
      "sourceFile": "dashboard/app/api/widrop/import/route.ts",
      "sourceLocation": "L1",
      "confidence": "EXTRACTED"
    }
  ],
  "edges": [
    {
      "id": "e2",
      "source": "dashboard_app_agenti_page",
      "target": "dashboard_app_agenti_page_agenti",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e10",
      "source": "dashboard_app_agenti_page",
      "target": "dashboard_components_agentspanel",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e11",
      "source": "dashboard_app_agenti_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e12",
      "source": "dashboard_app_agenti_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e13",
      "source": "dashboard_app_agenti_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e15",
      "source": "dashboard_app_agenti_page_agenti",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e38",
      "source": "dashboard_app_analisi_page",
      "target": "dashboard_components_costsmanager",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e39",
      "source": "dashboard_app_analisi_page",
      "target": "dashboard_components_daterangepicker",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e40",
      "source": "dashboard_app_analisi_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e41",
      "source": "dashboard_app_analisi_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e42",
      "source": "dashboard_app_analisi_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e51",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_app_api_agents_analyst_route_buildcontext",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e55",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_app_api_agents_analyst_route_post",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e57",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_lib_integrations",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e58",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e59",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e60",
      "source": "dashboard_app_api_agents_analyst_route",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e62",
      "source": "dashboard_app_api_agents_analyst_route_buildcontext",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e63",
      "source": "dashboard_app_api_agents_analyst_route_post",
      "target": "dashboard_app_api_agents_analyst_route_buildcontext",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e65",
      "source": "dashboard_app_api_agents_analyst_route_post",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e66",
      "source": "dashboard_app_api_agents_analyst_route_post",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e79",
      "source": "dashboard_app_api_costs_route",
      "target": "dashboard_app_api_costs_route_post",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e80",
      "source": "dashboard_app_api_costs_route",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e81",
      "source": "dashboard_app_api_costs_route",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e82",
      "source": "dashboard_app_api_costs_route_post",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e92",
      "source": "dashboard_app_api_integrations_route",
      "target": "dashboard_lib_integrations",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e94",
      "source": "dashboard_app_api_integrations_route",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e96",
      "source": "dashboard_app_api_integrations_route",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e97",
      "source": "dashboard_app_api_integrations_route",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e114",
      "source": "dashboard_app_api_meta_backfill_route",
      "target": "dashboard_app_api_meta_backfill_route_post",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e115",
      "source": "dashboard_app_api_meta_backfill_route",
      "target": "dashboard_lib_integrations",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e116",
      "source": "dashboard_app_api_meta_backfill_route",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e117",
      "source": "dashboard_app_api_meta_backfill_route",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e118",
      "source": "dashboard_app_api_meta_backfill_route",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e119",
      "source": "dashboard_app_api_meta_backfill_route_post",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e120",
      "source": "dashboard_app_api_meta_backfill_route_post",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e153",
      "source": "dashboard_app_api_widrop_import_route",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e154",
      "source": "dashboard_app_api_widrop_import_route",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e189",
      "source": "dashboard_app_integrazioni_meta_page",
      "target": "dashboard_app_integrazioni_meta_page_fmt",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e190",
      "source": "dashboard_app_integrazioni_meta_page",
      "target": "dashboard_app_integrazioni_meta_page_metapage",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e193",
      "source": "dashboard_app_integrazioni_meta_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e194",
      "source": "dashboard_app_integrazioni_meta_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e195",
      "source": "dashboard_app_integrazioni_meta_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e198",
      "source": "dashboard_app_integrazioni_meta_page_metapage",
      "target": "dashboard_app_integrazioni_meta_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e200",
      "source": "dashboard_app_integrazioni_meta_page_metapage",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e210",
      "source": "dashboard_app_integrazioni_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e211",
      "source": "dashboard_app_integrazioni_page",
      "target": "dashboard_lib_integrations",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e216",
      "source": "dashboard_app_integrazioni_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e217",
      "source": "dashboard_app_integrazioni_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e233",
      "source": "dashboard_app_integrazioni_shopify_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e234",
      "source": "dashboard_app_integrazioni_shopify_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e235",
      "source": "dashboard_app_integrazioni_shopify_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e262",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_app_ordini_page_daylabel",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e264",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_app_ordini_page_fmt",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e265",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_app_ordini_page_n",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e267",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_app_ordini_page_ordini",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e270",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_components_daterangepicker",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e271",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e272",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e273",
      "source": "dashboard_app_ordini_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e274",
      "source": "dashboard_app_ordini_page_fmt",
      "target": "dashboard_app_ordini_page_n",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e275",
      "source": "dashboard_app_ordini_page_ordini",
      "target": "dashboard_app_ordini_page_n",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e276",
      "source": "dashboard_app_ordini_page_ordini",
      "target": "dashboard_app_ordini_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e278",
      "source": "dashboard_app_ordini_page_ordini",
      "target": "dashboard_app_ordini_page_daylabel",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e279",
      "source": "dashboard_app_ordini_page_ordini",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e280",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_currentmonthstart",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e282",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_daylabel",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e284",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_fmt",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e286",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_home",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e289",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_n",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e290",
      "source": "dashboard_app_page",
      "target": "dashboard_app_page_netcell",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e294",
      "source": "dashboard_app_page",
      "target": "dashboard_components_agentspanel",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e296",
      "source": "dashboard_app_page",
      "target": "dashboard_components_daterangepicker",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e298",
      "source": "dashboard_app_page",
      "target": "dashboard_components_shipmentchart",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e299",
      "source": "dashboard_app_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e304",
      "source": "dashboard_app_page",
      "target": "dashboard_lib_alerts",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e307",
      "source": "dashboard_app_page",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e308",
      "source": "dashboard_app_page",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e309",
      "source": "dashboard_app_page_fmt",
      "target": "dashboard_app_page_n",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e310",
      "source": "dashboard_app_page_home",
      "target": "dashboard_app_page_n",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e311",
      "source": "dashboard_app_page_netcell",
      "target": "dashboard_app_page_n",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e312",
      "source": "dashboard_app_page_home",
      "target": "dashboard_app_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e313",
      "source": "dashboard_app_page_netcell",
      "target": "dashboard_app_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e315",
      "source": "dashboard_app_page_home",
      "target": "dashboard_app_page_daylabel",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e316",
      "source": "dashboard_app_page_home",
      "target": "dashboard_app_page_currentmonthstart",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e321",
      "source": "dashboard_app_page_home",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e323",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_draw",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e324",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_eur",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e325",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_fmt",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e329",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_readparams",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e331",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_simulate",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e332",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_app_simulatore_page_simulatore",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e335",
      "source": "dashboard_app_simulatore_page",
      "target": "dashboard_components_sidebar",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e336",
      "source": "dashboard_app_simulatore_page_eur",
      "target": "dashboard_app_simulatore_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e337",
      "source": "dashboard_app_simulatore_page_simulatore",
      "target": "dashboard_app_simulatore_page_fmt",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e338",
      "source": "dashboard_app_simulatore_page_simulatore",
      "target": "dashboard_app_simulatore_page_eur",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e339",
      "source": "dashboard_app_simulatore_page_simulatore",
      "target": "dashboard_app_simulatore_page_simulate",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e340",
      "source": "dashboard_app_simulatore_page_simulatore",
      "target": "dashboard_app_simulatore_page_readparams",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e341",
      "source": "dashboard_app_simulatore_page_simulatore",
      "target": "dashboard_app_simulatore_page_draw",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e349",
      "source": "dashboard_components_costsmanager",
      "target": "dashboard_components_costsmanager_costsmanager",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e387",
      "source": "dashboard_components_shipmentchart",
      "target": "dashboard_components_shipmentchart_dayshort",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e390",
      "source": "dashboard_components_shipmentchart",
      "target": "dashboard_components_shipmentchart_nicemax",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e391",
      "source": "dashboard_components_shipmentchart",
      "target": "dashboard_components_shipmentchart_segments",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e392",
      "source": "dashboard_components_shipmentchart",
      "target": "dashboard_components_shipmentchart_shipmentchart",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e394",
      "source": "dashboard_components_shipmentchart_shipmentchart",
      "target": "dashboard_components_shipmentchart_segments",
      "relation": "references",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e395",
      "source": "dashboard_components_shipmentchart_shipmentchart",
      "target": "dashboard_components_shipmentchart_dayshort",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e396",
      "source": "dashboard_components_shipmentchart_shipmentchart",
      "target": "dashboard_components_shipmentchart_nicemax",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e416",
      "source": "dashboard_lib_alerts",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e417",
      "source": "dashboard_lib_alerts",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e430",
      "source": "dashboard_lib_integrations",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e437",
      "source": "dashboard_lib_integrations",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e438",
      "source": "dashboard_lib_integrations",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e439",
      "source": "dashboard_lib_sync",
      "target": "dashboard_lib_integrations",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e444",
      "source": "dashboard_lib_sync",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e445",
      "source": "dashboard_lib_sync_syncmeta",
      "target": "dashboard_lib_integrations_resolvecreds",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e447",
      "source": "dashboard_lib_supabase",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e448",
      "source": "dashboard_lib_sync",
      "target": "dashboard_lib_supabase",
      "relation": "imports_from",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e449",
      "source": "dashboard_lib_sync",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e450",
      "source": "dashboard_lib_sync_syncmeta",
      "target": "dashboard_lib_supabase_getserversupabase",
      "relation": "calls",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e455",
      "source": "dashboard_lib_sync",
      "target": "dashboard_lib_sync_syncmeta",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e515",
      "source": "ingest_shopify",
      "target": "ingest_shopify_maporder",
      "relation": "contains",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e525",
      "source": "ingest_shopify",
      "target": "lib_shopify_map_orderitem",
      "relation": "imports",
      "confidence": "EXTRACTED"
    },
    {
      "id": "e636",
      "source": "docs_metrics_spec_3_il_lag_logistico_due_famiglie_di_cpd",
      "target": "docs_metrics_spec_3_2_acquisition_cohort_cpd_metrica_principale_di_redditività",
      "relation": "contains",
      "confidence": "EXTRACTED"
    }
  ]
};
