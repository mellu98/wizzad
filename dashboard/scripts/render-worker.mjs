#!/usr/bin/env node
// Il worker di render: la macchina che trasforma la coda in MP4.
//
// Gira su un computer qualunque con Node 18+ (Remotion scarica il resto):
//
//   node scripts/render-worker.mjs https://<dominio>/api/studio/callback/render/<token>
//   node scripts/render-worker.mjs <url> --loop     # resta in ascolto, un job al minuto
//   node scripts/render-worker.mjs <url> --drain    # svuota la coda ed esce (GitHub Actions)
//
// Il token è lo stesso del collettore (derivato dal segreto di firma): si
// legge una volta da chi amministra e si passa nell'URL. Il ciclo:
//
//   1. PRENDI: reclama il job più vecchio; arriva il pacchetto Remotion
//      (gli stessi file dell'export) e un upload firmato per l'MP4;
//   2. scrive i file in una cartella temporanea, `npm install`,
//      `npm run assets` (porta i sorgenti in locale: gli URL scadono),
//      `npm run render`;
//   3. carica out/*.mp4 sull'upload firmato e CONSEGNA. La piattaforma
//      rilegge lo storage prima di dichiarare fatto: una consegna senza
//      file non passa.
//
// Un errore consegna l'errore VERO: un job fallito con la ragione scritta
// vale più di un job sparito.

import { mkdtempSync, writeFileSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execSync } from "node:child_process";

const base = process.argv[2];
const loop = process.argv.includes("--loop");
// `--drain`: prendi tutto quello che c'è in coda, poi esci. È il modo giusto
// per un runner che ha un tempo massimo (GitHub Actions): `--loop` non
// finirebbe mai, un giro solo lascerebbe indietro il secondo job.
const drain = process.argv.includes("--drain");
const DRAIN_MAX = Number(process.env.RENDER_DRAIN_MAX ?? 6);
if (!base || !/^https?:\/\//.test(base)) {
  console.error("Uso: node render-worker.mjs https://<dominio>/api/studio/callback/render/<token> [--loop]");
  process.exit(1);
}
const nome = `worker@${process.env.HOSTNAME ?? "locale"}`;

async function chiama(corpo) {
  const r = await fetch(base, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return r.json();
}

function esegui(cmd, cwd) {
  console.log(`  $ ${cmd}`);
  execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1" } });
}

async function unGiro() {
  const presa = await chiama({ azione: "prendi", nome });
  if (!presa.ok) { console.error("prendi fallita:", presa.error ?? presa); return false; }
  if (!presa.job) { console.log("coda vuota."); return false; }

  const { job, files, upload } = presa;
  console.log(`▶ job ${job.id} · brand ${job.brand} · progetto ${job.project_id}`);
  const dir = mkdtempSync(join(tmpdir(), `render-${job.id}-`));

  try {
    for (const [percorso, contenuto] of Object.entries(files)) {
      const dest = join(dir, percorso);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenuto);
    }
    esegui("npm install --no-audit --no-fund", dir);
    esegui("npm run assets", dir);
    esegui("npm run render", dir);

    const out = join(dir, "out");
    const mp4 = readdirSync(out).find((f) => f.endsWith(".mp4"));
    if (!mp4) throw new Error("il render non ha prodotto nessun MP4 in out/");
    const filePath = join(out, mp4);
    console.log(`  carico ${mp4} (${(statSync(filePath).size / 1e6).toFixed(1)} MB)…`);

    const put = await fetch(upload.signedUrl, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", "x-upsert": "true" },
      body: readFileSync(filePath),
    });
    if (!put.ok) throw new Error(`upload fallito: HTTP ${put.status} ${await put.text().catch(() => "")}`);

    const esito = await chiama({ azione: "consegna", job_id: job.id, esito: "fatto", public_url: upload.publicUrl });
    if (!esito.ok) throw new Error(`consegna rifiutata: ${esito.error ?? "?"}`);
    console.log(`✓ job ${job.id} consegnato: ${upload.publicUrl}`);
    return true;
  } catch (e) {
    const errore = e instanceof Error ? e.message : String(e);
    console.error(`✗ job ${job.id}:`, errore);
    await chiama({ azione: "consegna", job_id: job.id, esito: "errore", errore }).catch(() => {});
    return true; // c'era lavoro: si riprova col prossimo giro
  }
}

if (loop) {
  console.log(`In ascolto su ${new URL(base).origin} — ctrl+C per fermare.`);
  for (;;) {
    const lavorato = await unGiro().catch((e) => { console.error(e); return false; });
    await new Promise((r) => setTimeout(r, lavorato ? 2_000 : 60_000));
  }
} else if (drain) {
  let fatti = 0;
  for (let i = 0; i < DRAIN_MAX; i++) {
    const lavorato = await unGiro().catch((e) => { console.error(e); return false; });
    if (!lavorato) break;
    fatti += 1;
  }
  console.log(`Svuotata: ${fatti} job in questo giro.`);
} else {
  await unGiro();
}
