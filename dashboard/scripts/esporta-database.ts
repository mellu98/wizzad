// Scarica dal database Supabase tutto quello che lo Studio sa e ha prodotto,
// prima di cancellare il progetto: una cartella di JSON (una tabella per file)
// e, se richiesto, i file del bucket `studio` (video, immagini, audio).
//
// Si lancia sul proprio computer, dalla cartella dashboard:
//
//   SUPABASE_URL=https://<ref>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=<chiave service_role> \
//   npx tsx scripts/esporta-database.ts [cartella] [--file]
//
// - `cartella`: dove scrivere (default `backup-supabase/<data>`, ignorata da git);
// - `--file`: scarica anche i file dello storage. Possono essere gigabyte, e si
//   riprende senza riscaricare quello che c'è già.
//
// Cosa NON esporta, di proposito: le tabelle che tengono credenziali
// (`integration_settings`, `mcp_keys`) — un backup che contiene chiavi è una
// fuga che aspetta il suo momento — e i dati di clienti e ordini, che non sono
// conoscenza dello Studio. Per una copia INTERA del database (schema, dati,
// tutto) la strada giusta è `pg_dump`: vedi docs/studio-manuale.md, «Prima di
// cancellare il database».
//
// La chiave service_role si passa come variabile d'ambiente sulla riga di
// comando: non si scrive in un file del repo e lo script non la stampa mai.

import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

// La conoscenza dello Studio e quello che ha prodotto, raggruppata per
// argomento. L'ordine è quello in cui servirebbe per ricostruire.
const TABELLE: Record<string, string[]> = {
  "motori e prezzi": ["ai_models", "listino_fornitori", "llm_prezzi", "cost_rules", "billing_plans"],
  "stili e preset": ["studio_styles", "studio_style_versions", "studio_style_proposte", "studio_preset"],
  "volti e luoghi": ["studio_avatars", "studio_luoghi"],
  "ads": ["studio_folders", "studio_projects", "studio_scenes", "studio_montaggi", "studio_jobs"],
  "libreria": ["studio_assets"],
  "statiche": ["studio_static_batches", "studio_static_items"],
  "bibbia": ["bibbia_sections", "bibbia_versions", "bibbia_proposals"],
  "concorrenti": ["ref_brands", "ref_ads", "ref_letture", "ref_avvistamenti"],
  "clipping": ["clip_projects", "clip_moments", "clip_accounts"],
  "hermes e tool": ["hermes_skills", "hermes_knowledge", "agent_registry", "agent_registry_versions", "tool_runs"],
  "procedure": ["kb_spazi", "kb_pagine", "kb_template"],
};
const MAI = new Set(["integration_settings", "mcp_keys"]);
const BUCKET = "studio";
const PAGINA = 1000;

const url = process.env.SUPABASE_URL;
const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chiave) {
  console.error("Mancano SUPABASE_URL e/o SUPABASE_SERVICE_ROLE_KEY fra le variabili d'ambiente.");
  process.exit(1);
}
const args = process.argv.slice(2);
const conFile = args.includes("--file");
const oggi = new Date().toISOString().slice(0, 10);
const radice = resolve(args.find((a) => !a.startsWith("--")) ?? join("backup-supabase", oggi));
const db = createClient(url, chiave, { auth: { persistSession: false } });

type Esito = { tabella: string; righe: number; errore?: string };
const esiti: Esito[] = [];

async function esportaTabella(gruppo: string, t: string) {
  if (MAI.has(t)) return;
  const righe: unknown[] = [];
  for (let da = 0; ; da += PAGINA) {
    const { data, error } = await db.from(t).select("*").range(da, da + PAGINA - 1);
    if (error) { esiti.push({ tabella: t, righe: righe.length, errore: error.message }); return; }
    righe.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }
  const f = join(radice, "tabelle", gruppo.replace(/\s+/g, "-"), `${t}.json`);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(righe, null, 1));
  esiti.push({ tabella: t, righe: righe.length });
  console.log(`  ${t}: ${righe.length} righe`);
}

// Lo storage non ha un «elenca tutto»: si scende cartella per cartella.
async function elenca(prefisso: string, out: { nome: string; byte: number }[]) {
  for (let da = 0; ; da += PAGINA) {
    const { data, error } = await db.storage.from(BUCKET).list(prefisso, { limit: PAGINA, offset: da });
    if (error) throw new Error(`elenco di «${prefisso || "/"}»: ${error.message}`);
    for (const x of data ?? []) {
      const percorso = prefisso ? `${prefisso}/${x.name}` : x.name;
      if (x.id === null) await elenca(percorso, out); // cartella
      else out.push({ nome: percorso, byte: Number((x.metadata as { size?: number } | null)?.size ?? 0) });
    }
    if (!data || data.length < PAGINA) break;
  }
}

async function scaricaFile() {
  console.log(`\nFile del bucket «${BUCKET}»`);
  const tutti: { nome: string; byte: number }[] = [];
  await elenca("", tutti);
  const totale = tutti.reduce((s, x) => s + x.byte, 0);
  console.log(`  ${tutti.length} file, ${(totale / 1e9).toFixed(2)} GB`);
  const base = join(radice, "storage", BUCKET);
  const falliti: string[] = [];
  let fatti = 0, saltati = 0;
  for (const x of tutti) {
    const f = resolve(base, x.nome);
    if (!f.startsWith(resolve(base) + sep)) { falliti.push(`${x.nome}\tpercorso fuori dalla cartella`); continue; }
    if (existsSync(f) && (x.byte === 0 || statSync(f).size === x.byte)) { saltati++; continue; }
    const { data, error } = await db.storage.from(BUCKET).download(x.nome);
    if (error || !data) { falliti.push(`${x.nome}\t${error?.message ?? "vuoto"}`); continue; }
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, Buffer.from(await data.arrayBuffer()));
    if (++fatti % 50 === 0) console.log(`  … ${fatti + saltati}/${tutti.length}`);
  }
  if (falliti.length) writeFileSync(join(radice, "storage", "non-scaricati.txt"), falliti.join("\n"));
  console.log(`  scaricati ${fatti}, già presenti ${saltati}, falliti ${falliti.length}${falliti.length ? " (elenco in storage/non-scaricati.txt)" : ""}`);
  return falliti.length;
}

async function main() {
  console.log(`Esporto in ${radice}\n`);
  for (const [gruppo, tabelle] of Object.entries(TABELLE)) {
    console.log(gruppo);
    for (const t of tabelle) await esportaTabella(gruppo, t);
  }
  const ko = esiti.filter((e) => e.errore);
  let fileKo = 0;
  if (conFile) fileKo = await scaricaFile();
  else console.log("\nFile dello storage NON scaricati: rilancia con --file per prenderli (cancellando il progetto spariscono).");

  writeFileSync(join(radice, "indice.json"), JSON.stringify({ esportato_il: new Date().toISOString(), progetto: new URL(url!).host, tabelle: esiti, file: conFile }, null, 1));
  if (ko.length) { console.log("\nTabelle non esportate:"); for (const e of ko) console.log(`  ${e.tabella}: ${e.errore}`); }
  console.log(`\n${ko.length === 0 && fileKo === 0 ? "FATTO" : "FATTO CON ERRORI"} — ${esiti.length - ko.length} tabelle, ${esiti.reduce((s, e) => s + e.righe, 0)} righe`);
  process.exit(ko.length === 0 && fileKo === 0 ? 0 : 1);
}

main().catch((e) => { console.error(`Fermo: ${e instanceof Error ? e.message : e}`); process.exit(1); });
