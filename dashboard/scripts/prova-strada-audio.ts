import { stradaAudio, LINGUE_NATIVE_BUONE } from "../lib/studio/strada-audio";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
const base = { lingua: "it", modo: "auto", parla: true, voltoUmano: true, elevenPronto: true, inserto: false };

console.log("── automatico");
prova("italiano, volto, ElevenLabs → doppiata", stradaAudio(base).strada === "doppiata");
prova("doppiata porta l'avviso del ridoppio", /ridoppi/.test(stradaAudio(base).avviso ?? ""));
prova("inglese → nativa senza avviso", stradaAudio({ ...base, lingua: "en" }).strada === "nativa" && stradaAudio({ ...base, lingua: "en" }).avviso === null);
prova("portoghese brasiliano → doppiata", stradaAudio({ ...base, lingua: "pt-BR" }).strada === "doppiata");
prova("tedesco → doppiata", stradaAudio({ ...base, lingua: "de" }).strada === "doppiata");
prova("italiano senza ElevenLabs → nativa CON avviso", stradaAudio({ ...base, elevenPronto: false }).strada === "nativa" && /Collega ElevenLabs/.test(stradaAudio({ ...base, elevenPronto: false }).avviso ?? ""));
prova("inglese senza ElevenLabs → nativa senza avviso", stradaAudio({ ...base, lingua: "en", elevenPronto: false }).avviso === null);
prova("oggetto parlante italiano → nativa con avviso", stradaAudio({ ...base, voltoUmano: false }).strada === "nativa" && stradaAudio({ ...base, voltoUmano: false }).avviso !== null);
prova("oggetto parlante inglese → nativa senza avviso", stradaAudio({ ...base, voltoUmano: false, lingua: "en" }).avviso === null);

console.log("── scelte esplicite e muto");
prova("parlata vince sulla lingua", stradaAudio({ ...base, modo: "parlata" }).strada === "nativa");
prova("voce esplicita → voce", stradaAudio({ ...base, modo: "voce" }).strada === "voce");
prova("voce senza ElevenLabs → avviso, non doppiata", stradaAudio({ ...base, modo: "voce", elevenPronto: false }).strada === "voce" && stradaAudio({ ...base, modo: "voce", elevenPronto: false }).avviso !== null);
prova("muta → muta anche in italiano", stradaAudio({ ...base, modo: "muta" }).strada === "muta");
prova("inserto → muta qualunque sia il modo", stradaAudio({ ...base, inserto: true, modo: "parlata" }).strada === "muta");
prova("senza battuta → muta", stradaAudio({ ...base, parla: false }).strada === "muta");
prova("modo null → automatico", stradaAudio({ ...base, modo: null }).strada === "doppiata");
prova("modo sconosciuto → automatico", stradaAudio({ ...base, modo: "boh" }).strada === "doppiata");

console.log("── la lista delle lingue native buone è dichiarata");
prova("solo l'inglese", LINGUE_NATIVE_BUONE.length === 1 && LINGUE_NATIVE_BUONE[0] === "en");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
