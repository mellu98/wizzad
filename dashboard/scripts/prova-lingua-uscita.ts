import { bloccoUscita, rilevaLingua, testoDaRisposta, linguaSbagliata, insistenzaLingua, SEGNALI_MINIMI } from "../lib/lingua-uscita";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}

const IT = "Questa è la lettura dell'ad di riferimento: il conduttore apre con una domanda che non ha una risposta ovvia, e l'ospite risponde con un dettaglio che nessuno si aspetta. La struttura regge perché ogni battuta porta chi guarda un passo più vicino alla credenza che serve prima dell'offerta, senza mai dire il prezzo prima dell'ancoraggio.";
const EN = "This is the reading of the reference ad: the host opens with a question that has no obvious answer, and the guest replies with a detail nobody expects. The structure works because every line brings the viewer one step closer to the belief that is needed before the offer, without ever stating the price before the anchor.";
const PT = "Esta é a leitura do anúncio de referência: o apresentador abre com uma pergunta que não tem uma resposta óbvia, e o convidado responde com um detalhe que ninguém espera. A estrutura funciona porque cada fala leva quem assiste um passo mais perto da crença que é necessária antes da oferta.";
const DE = "Das ist die Lesung der Referenzanzeige: der Moderator öffnet mit einer Frage, die keine offensichtliche Antwort hat, und der Gast antwortet mit einem Detail, das niemand erwartet. Die Struktur funktioniert, weil jede Zeile den Zuschauer einen Schritt näher an den Glauben bringt, der vor dem Angebot nötig ist.";

console.log("── rilevaLingua");
prova("italiano lungo → it", rilevaLingua(IT).lingua === "it", JSON.stringify(rilevaLingua(IT)));
prova("inglese lungo → en", rilevaLingua(EN).lingua === "en", JSON.stringify(rilevaLingua(EN)));
prova("portoghese lungo → pt", rilevaLingua(PT).lingua === "pt", JSON.stringify(rilevaLingua(PT)));
prova("tedesco lungo → de", rilevaLingua(DE).lingua === "de", JSON.stringify(rilevaLingua(DE)));
prova("titolo corto → null (non si giudica)", rilevaLingua("The bald guy on trial").lingua === null);
prova("sotto la soglia di segnali → null", rilevaLingua("che non per una della").segnali < SEGNALI_MINIMI && rilevaLingua("che non per una della").lingua === null);
const MISTO = IT + "\n" + EN;
prova("italiano + inglese in parti uguali → null (misto)", rilevaLingua(MISTO).lingua === null, JSON.stringify(rilevaLingua(MISTO)));
const CITAZIONE = IT + " Come dice l'ad: «the best sleep of your life».";
prova("italiano con una citazione inglese → it", rilevaLingua(CITAZIONE).lingua === "it", JSON.stringify(rilevaLingua(CITAZIONE)));
prova("vuoto → null", rilevaLingua("").lingua === null);

console.log("── testoDaRisposta");
const risposta = [
  { type: "text", text: "Ecco la lettura." },
  { type: "tool_use", name: "lettura", input: { angolo: "prezzo", struttura: [{ parte: "apertura", cosa: EN }], id: "x1", n: 3 } },
];
const t = testoDaRisposta(risposta);
prova("prende il testo e i valori lunghi dei tool", t.includes("Ecco la lettura.") && t.includes("reference ad"));
prova("non prende gli enum corti", !t.includes("prezzo") && !t.includes("x1"));
prova("content non-array → stringa vuota", testoDaRisposta(null) === "" && testoDaRisposta("ciao") === "");

console.log("── linguaSbagliata");
prova("italiano atteso, risposta inglese → sbagliata", linguaSbagliata("italiano", [{ type: "text", text: EN }]).sbagliata === true);
prova("italiano atteso, risposta italiana → giusta", linguaSbagliata("italiano", [{ type: "text", text: IT }]).sbagliata === false);
prova("italiano atteso, risposta corta → non si giudica", linguaSbagliata("italiano", [{ type: "text", text: "Fatto." }]).sbagliata === false);
prova("pubblico en, risposta inglese → non si controlla", linguaSbagliata({ pubblico: "en" }, [{ type: "text", text: EN }]).sbagliata === false);
prova("motore, risposta inglese → non si controlla", linguaSbagliata("motore", [{ type: "text", text: EN }]).sbagliata === false);
prova("tool-use in inglese → sbagliata", linguaSbagliata("italiano", [{ type: "tool_use", name: "x", input: { lettura: EN } }]).sbagliata === true);

console.log("── bloccoUscita");
prova("italiano apre con la regola", bloccoUscita("italiano").startsWith("LINGUA DELLA RISPOSTA: ITALIANO"));
prova("italiano dice che l'input può essere in un'altra lingua", /in un'altra lingua/.test(bloccoUscita("italiano")));
prova("motore: inglese per i motori, italiano per chi gestisce", /INGLESE/.test(bloccoUscita("motore")) && /ITALIANO/.test(bloccoUscita("motore")));
prova("pubblico de nomina la lingua nativa", /Deutsch/.test(bloccoUscita({ pubblico: "de" })) && /italiano/.test(bloccoUscita({ pubblico: "de" })));
prova("pubblico sconosciuto ripiega sull'italiano", /Italiano/.test(bloccoUscita({ pubblico: "xx" })));
prova("insistenza nomina la lingua sbagliata", /inglese/.test(insistenzaLingua("en")) && /ITALIANO/.test(insistenzaLingua("en")));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
