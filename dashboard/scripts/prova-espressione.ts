import { resa, stabilitaV3, eV3, MODELLO_TTS_DEFAULT } from "../lib/voce/espressione";
import { EMOZIONI } from "../lib/studio/emozioni";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
const T = "Mi svegliavo ogni notte e non capivo perché.";

console.log("── v3: tag e stabilità discreta");
const v3e = resa({ testo: T, modello: "eleven_v3", emozione: "energico" });
prova("energico su v3 mette il tag davanti", v3e.testo.startsWith("[excited] ") && v3e.tag === "[excited]");
prova("stabilità v3 è uno dei tre valori", [0, 0.5, 1].includes(Number(v3e.settings.stability)));
prova("con emozione scende di un gradino (conversazionale 0.45 → 0)", v3e.settings.stability === 0, String(v3e.settings.stability));
const v3n = resa({ testo: T, modello: "eleven_v3" });
prova("neutro su v3: niente tag, testo intatto", v3n.tag === null && v3n.testo === T);
prova("neutro conversazionale → 0.5", v3n.settings.stability === 0.5);
prova("«piatto» è neutro", resa({ testo: T, modello: "eleven_v3", emozione: "piatto" }).tag === null);
prova("v3 non manda style né speed", !("style" in v3n.settings) && !("speed" in v3n.settings));
prova("emozione sconosciuta → nessun tag inventato", resa({ testo: T, modello: "eleven_v3", emozione: "boh" }).tag === null);
prova("sollevato porta il sospiro", /\[sighs\]/.test(resa({ testo: T, modello: "eleven_v3", emozione: "sollevato" }).testo));
prova("ogni emozione del catalogo ha un tag v3", EMOZIONI.every((e) => resa({ testo: T, modello: "eleven_v3", emozione: e.id }).tag !== null), EMOZIONI.filter((e) => resa({ testo: T, modello: "eleven_v3", emozione: e.id }).tag === null).map((e) => e.id).join(","));

console.log("── v2: niente tag, parametri continui");
const v2e = resa({ testo: T, modello: "eleven_multilingual_v2", emozione: "energico" });
prova("v2 non scrive tag nel testo (li leggerebbe)", v2e.testo === T && v2e.tag === null);
prova("energico abbassa la stabilità e alza lo stile", Number(v2e.settings.stability) < 0.45 && Number(v2e.settings.style) > 0.4);
prova("v2 tiene speed e style", "speed" in v2e.settings && "style" in v2e.settings);
const v2t = resa({ testo: T, modello: "eleven_multilingual_v2", emozione: "esausto" });
prova("esausto rallenta", Number(v2t.settings.speed) < 1);
prova("i parametri restano nei limiti", Number(v2e.settings.stability) >= 0.15 && Number(v2e.settings.style) <= 0.9);
prova("neutro v2 = preset invariato", resa({ testo: T, modello: "eleven_multilingual_v2" }).settings.stability === 0.45);

console.log("── base e default");
prova("la base del preset entra (autorevole 0.62 → v3 0.5)", resa({ testo: T, modello: "eleven_v3", base: { stability: 0.62 } }).settings.stability === 0.5);
prova("stabilitaV3 arrotonda", stabilitaV3(0.1) === 0 && stabilitaV3(0.4) === 0.5 && stabilitaV3(0.8) === 1);
prova("eV3 riconosce il modello", eV3("eleven_v3") && !eV3("eleven_multilingual_v2") && !eV3(null));
prova("il default è v3", eV3(MODELLO_TTS_DEFAULT));
prova("testo con spazi ai bordi si pulisce", resa({ testo: "  ciao  ", modello: "eleven_v3" }).testo === "ciao");

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
