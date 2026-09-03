import { controlla, pubblicabile, combinazioni, bloccoLetteraNativa, BEATS, HOOK_MAX, parole } from "../lib/studio/native-lettera";

let ok = 0, ko = 0;
function prova(nome: string, cond: boolean, dettaglio?: string) {
  if (cond) { ok++; console.log("  ok ", nome); }
  else { ko++; console.log("  KO ", nome, dettaglio ? `— ${dettaglio}` : ""); }
}
const frase = "Mi svegliavo alle tre con la mascella che pulsava e non capivo perché, e mia moglie si girava dall'altra parte senza dire niente. ";
const corpo = (n: number) => Array.from({ length: n }, () => frase).join("");
const buona =
  "Il dentista mi ha guardato i molari e ha detto una parola che non avevo mai sentito.\n" +
  "Mi chiamo Paolo, ho 47 anni, vivo a Monza e faccio il geometra. " + corpo(6) +
  "Ho provato il bite della farmacia, ho provato la melatonina, ho provato lo yoga la sera: tutti lavorano sul sonno, nessuno sul muscolo. " + corpo(8) +
  "La causa è il massetere che resta contratto anche a riposo. " + corpo(6) +
  "Poi mia cognata mi ha portato il bite Onyx, che tiene la mascella in posizione neutra. " + corpo(8) +
  "La seconda settimana mi sono svegliato senza dolore. " + corpo(4) +
  "Ha una garanzia di 90 giorni; l'ho trovato sul loro sito, se vuoi guardarlo.";

console.log("── una lettera buona");
const r1 = controlla(buona, { prodotto: "Onyx", alternative: ["bite della farmacia", "melatonina", "yoga"] });
prova("passa", pubblicabile(r1), r1.map((x) => x.testo).join(" | "));
prova("è lunga abbastanza", parole(buona) >= 700);

console.log("── hook");
const conProdotto = "Il bite Onyx mi ha cambiato la vita. " + buona.slice(80);
prova("prodotto nei primi 125 caratteri → ferma", controlla(conProdotto, { prodotto: "Onyx" }).some((x) => x.gravita === "ferma" && /125/.test(x.testo)));
prova("domanda nell'hook → avvisa", controlla("Sai perché ti svegli con la mascella dura? " + buona.slice(90), { prodotto: "Onyx" }).some((x) => /Domanda/.test(x.testo)));
prova(`HOOK_MAX è ${HOOK_MAX}`, HOOK_MAX === 125);

console.log("── il prodotto entra tardi");
const presto = "Il dentista mi ha guardato i molari.\nDa quando uso Onyx dormo. " + buona.slice(120);
prova("prodotto nel primo terzo → ferma", controlla(presto, { prodotto: "Onyx" }).some((x) => /entra al/.test(x.testo)));
prova("prodotto mai nominato → avvisa", controlla(buona.replace(/Onyx/g, "quello"), { prodotto: "Onyx" }).some((x) => /mai nominato/.test(x.testo)));

console.log("── lunghezza");
prova("corta → ferma", controlla("Mi chiamo Paolo e ho 47 anni. Ho provato tutto.").some((x) => x.gravita === "ferma" && /caratteri/.test(x.testo)));
prova("col riferimento vince il riferimento (±10%)", controlla(buona, { paroleRiferimento: 2000 }).some((x) => /riferimento/.test(x.testo)));
prova("nella banda del riferimento passa", !controlla(buona, { prodotto: "Onyx", paroleRiferimento: parole(buona) + 20, alternative: ["melatonina"] }).some((x) => /riferimento/.test(x.testo)));

console.log("── tentativi e chiusura");
prova("alternative non nominate → ferma", controlla(buona, { prodotto: "Onyx", alternative: ["cerotti", "spray", "cuscino"] }).some((x) => /Alternative nominate/.test(x.testo)));
prova("nessun «ho provato» → avvisa", controlla(buona.replace(/ho provato/gi, "C'era"), { prodotto: "Onyx" }).some((x) => /tentativo fallito/.test(x.testo)));
prova("«compra ora» in coda → ferma", controlla(buona + " Compra ora, ultimi pezzi!", { prodotto: "Onyx", alternative: ["melatonina"] }).some((x) => /Chiusura dura/.test(x.testo)));
prova("«compra ora» a metà non è la chiusura", !controlla(buona.replace("La causa", "Compra ora. La causa"), { prodotto: "Onyx", alternative: ["melatonina"] }).some((x) => /Chiusura dura/.test(x.testo)));

console.log("── conti e dottrina");
prova("4 hook × 4 narratori = 16 ads", combinazioni(4, 4) === 16 && combinazioni(4, 0) === 4);
prova("dieci beat, il prodotto è il sesto", BEATS.length === 10 && BEATS[5].id === "prodotto");
prova("la dottrina nomina 125 e il terzo", /125/.test(bloccoLetteraNativa()) && /33%/.test(bloccoLetteraNativa()));
prova("vuoto → ferma", controlla("").some((x) => x.gravita === "ferma"));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "FALLITE"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
