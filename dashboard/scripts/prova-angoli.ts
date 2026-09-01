/**
 * Prove del catalogo degli angoli e della piramide (`lib/studio/angoli.ts`).
 *
 * `npx tsx scripts/prova-angoli.ts`. Nessun database, nessuna rete.
 *
 * Un catalogo di dati si rompe in silenzio: un `piano` scritto male, un arco
 * che non esiste, due angoli con lo stesso id. Niente di tutto questo fallisce
 * a runtime — produce una schermata con un buco, o un angolo che non compare
 * mai. Queste prove tengono ferma l'integrità del catalogo prima ancora della
 * matematica.
 */
import {
  PIANI, ANGOLI, ARCHI, pianoById, angoloById, angoliDiArco, angoliDelPiano,
  strati, scala, scalaIntera, lettura, rischioAccount,
  type PianoId,
} from "../lib/studio/angoli";
import { FLOWS, sezioniDelFlow, flowById } from "../lib/studio/flows";

let ok = 0, ko = 0;
const eq = (n: string, a: unknown, b: unknown) => {
  const uguale = typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) < 0.005 : JSON.stringify(a) === JSON.stringify(b);
  if (uguale) { ok++; console.log(`  ✓ ${n}`); }
  else { ko++; console.log(`  ✗ ${n}\n      atteso ${JSON.stringify(b)}\n      avuto  ${JSON.stringify(a)}`); }
};
const titolo = (s: string) => console.log(`\n${s.toUpperCase()}`);

titolo("l'integrità del catalogo");
eq("cinque piani",          PIANI.length, 5);
eq("ventitré angoli",       ANGOLI.length, 23);
eq("quattro archi",         ARCHI.length, 4);
eq("nessun id di angolo doppio",
   new Set(ANGOLI.map((a) => a.id)).size, ANGOLI.length);
eq("nessun id di piano doppio",
   new Set(PIANI.map((p) => p.id)).size, PIANI.length);
eq("i livelli vanno da 1 a 5 senza buchi",
   [...PIANI].map((p) => p.livello).sort((a, b) => a - b), [1, 2, 3, 4, 5]);
eq("ogni angolo punta a un arco che esiste",
   ANGOLI.filter((a) => !ARCHI.some((x) => x.id === a.arco)).map((a) => a.id), []);
eq("ogni angolo punta a un piano che esiste, o a nessuno",
   ANGOLI.filter((a) => a.piano != null && pianoById(a.piano) == null).map((a) => a.id), []);
eq("ogni angolo ha un modello da riempire",
   ANGOLI.filter((a) => a.modello.trim() === "").length, 0);
eq("ogni angolo dichiara come si rompe",
   ANGOLI.filter((a) => a.guardrail.trim() === "").length, 0);
eq("ogni arco ha quattro battiti",
   ARCHI.filter((a) => a.battiti.length !== 4).map((a) => a.id), []);

titolo("le quattro famiglie, con le loro misure");
eq("sei angoli di paura",    angoliDiArco("paura").length, 6);
eq("sei di identità",        angoliDiArco("identita").length, 6);
eq("cinque sedie del podcast", angoliDiArco("podcast").length, 5);
eq("sei di listicle",        angoliDiArco("listicle").length, 6);
eq("un arco inventato non ha angoli", angoliDiArco("boh").length, 0);

titolo("gli strati non sono bisogni, e si dichiarano");
eq("sono due",                  strati().length, 2);
eq("la reazione del conduttore", strati().some((a) => a.id === "reazione_host"), true);
eq("e l'assaggio numerato",      strati().some((a) => a.id === "conto_alla_rovescia"), true);
// Il punto: uno strato non deve MAI comparire fra gli angoli di un piano, o
// verrebbe testato come se si reggesse da solo.
eq("nessuno strato finisce dentro un piano",
   PIANI.flatMap((p) => angoliDelPiano(p.id)).filter((a) => a.piano == null).length, 0);
eq("i piani coprono tutti gli angoli che non sono strati",
   PIANI.flatMap((p) => angoliDelPiano(p.id)).length, ANGOLI.length - strati().length);

titolo("la piramide: il prezzo di ogni piano");
eq("il corpo ha il clic più veloce",   pianoById("corpo")!.clic, "il più veloce");
eq("e chiede la prova più pesante",    pianoById("corpo")!.prova, "pesante");
eq("il diventare ha il clic più lento", pianoById("diventare")!.clic, "il più lento");
eq("e quasi nessuna prova",             pianoById("diventare")!.prova, "quasi nessuna");
eq("un piano inventato non esiste",     pianoById("piano_terra"), null);
eq("nemmeno null",                      pianoById(null), null);

titolo("il cheat code della compliance");
eq("il corpo è il piano più esposto",  rischioAccount("corpo"), "alto");
eq("la sicurezza sta in mezzo",        rischioAccount("sicurezza"), "medio");
eq("dal terzo in su si respira",       rischioAccount("appartenenza"), "basso");
eq("lo status pure",                   rischioAccount("status"), "basso");
eq("e il diventare anche",             rischioAccount("diventare"), "basso");

titolo("la scala: un piano sotto, un piano sopra");
const s3 = scala("appartenenza");
eq("sotto c'è la sicurezza",  s3.sotto!.piano.id, "sicurezza");
eq("sopra c'è lo status",     s3.sopra!.piano.id, "status");
eq("e portano i loro angoli", s3.sopra!.angoli.length > 0, true);
// Ai due estremi la scala si ferma invece di inventare un piano.
eq("sotto il corpo non c'è niente",       scala("corpo").sotto, null);
eq("ma sopra sì",                          scala("corpo").sopra!.piano.id, "sicurezza");
eq("sopra il diventare non c'è niente",   scala("diventare").sopra, null);
eq("un piano inventato non ha scala",     scala("boh" as PianoId), { sotto: null, sopra: null });
eq("la scala intera ha cinque gradini",   scalaIntera().length, 5);
eq("e parte dal basso",                   scalaIntera()[0].piano.livello, 1);

titolo("leggere un cruscotto che sembra rotto");
// CTR alto e conversione bassa: il piano è troppo basso per il prezzo.
eq("dal corpo si sale alla sicurezza",
   lettura("ctr_alto_conversione_bassa", "corpo").verso, "sicurezza");
eq("e lo dice perché",
   lettura("ctr_alto_conversione_bassa", "corpo").significato.includes("troppo basso"), true);
// CTR basso e conversione alta: il piano è troppo alto per il freddo.
eq("dallo status si scende all'appartenenza",
   lettura("ctr_basso_conversione_alta", "status").verso, "appartenenza");
// Un vincitore che si spegne si sposta di un piano in su, non si riscrive.
eq("un vincitore che muore sale",
   lettura("vincitore_che_si_spegne", "sicurezza").verso, "appartenenza");
eq("e la mossa non e' riscrivere l'ad",
   lettura("vincitore_che_si_spegne", "sicurezza").mossa.includes("Stesso prodotto"), true);
// Ai bordi non si inventa un piano che non c'è.
eq("sopra il diventare non si sale",
   lettura("vincitore_che_si_spegne", "diventare").verso, null);
eq("sotto il corpo non si scende",
   lettura("ctr_basso_conversione_alta", "corpo").verso, null);
// Niente salvataggi: la mossa è arrivare ai piani condivisibili, e se ci sei
// già non ti si dice di andarci.
eq("dal corpo si punta all'appartenenza",
   lettura("cpa_ok_niente_salvataggi", "corpo").verso, "appartenenza");
eq("chi è già sui piani alti non riceve un consiglio inutile",
   lettura("cpa_ok_niente_salvataggi", "status").verso, null);

titolo("gli archi, e la regola che ognuno esiste per proteggere");
const arco = (id: string) => ARCHI.find((a) => a.id === id)!;
eq("la paura finisce col controllo",   arco("paura").battiti[3], "controllo");
eq("l'identità finisce con l'appartenenza", arco("identita").battiti[3], "appartenenza");
eq("il podcast atterra morbido",       arco("podcast").battiti[3], "atterraggio morbido");
eq("la listicle finisce col clic",     arco("listicle").battiti[3], "il clic");
eq("la regola del podcast separa parlato e sovrimpressione",
   arco("podcast").regola.includes("MECCANISMO") && arco("podcast").regola.includes("PRODOTTO"), true);
eq("ogni arco dice anche come si vede che si è rotto",
   ARCHI.filter((a) => a.rottura.trim() === "").length, 0);

titolo("i quattro archi hanno un flow nel catalogo del framework");
for (const [arcoId, flowId] of [
  ["paura", "paura_agency"],
  ["identita", "identita_rituale"],
  ["podcast", "podcast_origliato"],
  ["listicle", "listicle_feeder"],
] as const) {
  eq(`«${arcoId}» ha il suo flow`, flowById(flowId) != null, true);
  eq(`e tutte le sue sezioni esistono`,
     sezioniDelFlow(flowId).length, flowById(flowId)!.sezioni.length);
}
eq("nessun flow del catalogo ha sezioni fantasma",
   FLOWS.filter((f) => sezioniDelFlow(f.id).length !== f.sezioni.length).map((f) => f.id), []);
eq("nessun id di flow doppio",
   new Set(FLOWS.map((f) => f.id)).size, FLOWS.length);

titolo("gli angoli portano la prova, dove esiste");
const conProva = ANGOLI.filter((a) => (a.prova ?? "").trim() !== "");
eq("più di metà degli angoli ha un'ad vera dietro", conProva.length > ANGOLI.length / 2, true);
eq("e ogni prova dichiara i giorni in aria",
   conProva.filter((a) => !/giorni/.test(a.prova!)).map((a) => a.id), []);
// L'angolo con la corsa più lunga citata nella serie.
eq("lo specchio porta i 921 giorni",
   angoloById("specchio_identita")!.prova!.includes("921"), true);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
if (ko > 0) process.exit(1);
