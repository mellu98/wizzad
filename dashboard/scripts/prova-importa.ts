// Le prove dell'import copione: `npx tsx scripts/prova-importa.ts`.
//
// Il fixture è (un estratto fedele de) il copione VERO incollato dal CEO:
// timestamp in grassetto incollati alla direzione, ON SCREEN, separatori,
// blocchi lunghi e sovraccarichi di parole. Se il formato reale cambia,
// queste prove sono il posto dove si vede.
import { importaCopione } from "../lib/studio/importa-copione";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

const COPIONE = `**[00:00 – 00:02]***[ON SCREEN: mostra uno store Shopify anonimo con prodotti AliExpress]*
Questo è un cimitero di soldi.

**[00:02 – 00:05]***[ON SCREEN: schermata di un corso online da 997€, guru sorridente con Lamborghini]*
Anche questo è un cimitero di soldi.

**[00:05 – 00:07]***[ON SCREEN: busta paga da dipendente oppure fattura da freelancer con le ore contate]*
E questo pure.

---

**[00:07 – 00:14]**
Ho costruito un brand da zero e l'ho venduto a 177.000 dollari.
Con lo stesso metodo ho aiutato 155 imprenditori italiani a fare lo stesso.
Adesso ti spiego esattamente come funziona.

---

**[00:26 – 00:34]**
E chiunque abbia capito come funzionano i brand che valgono decine di milioni —
Gymshark, Fenty Beauty, Whoop qualunque brand DTC che conosci —
sa che il valore non è nel fatturato mensile.
È nell'asset. Nel brand. Nell'equity. Nel netto che produce ogni mese.

---

**[01:06 – 01:18]**
Cos'è esattamente un brand DTC vendibile?
Quando vai su Zalando, non stai comprando prodotti di Zalando.
Stai comprando brand che Zalando ospita sulla propria piattaforma.
Quei brand hanno un valore autonomo. Un prezzo di mercato.
Vengono comprati e venduti come aziende.
Il punto è che internet ha livellato il campo.
Oggi puoi costruire lo stesso tipo di brand —
con prodotto, store, advertising e logistica reale —
senza avere dieci anni di esperienza alle spalle e senza avere decine di migliaia di euro.

---

Guardala. E poi decidi tu.`;

const r = importaCopione(COPIONE, "it");

ok(r.scene.length === 7, `scene riconosciute: ${r.scene.length}, attese 7`);

// I timestamp sono la durata VERA, anche incollati alla direzione.
const s1 = r.scene[0];
ok(s1.durata === 2 && s1.da === 0 && s1.a === 2, `scena 1: durata ${s1.durata}s (attesi 2)`);
ok(s1.speech === "Questo è un cimitero di soldi.", `scena 1 speech: «${s1.speech}»`);
ok((s1.indicazione ?? "").includes("store Shopify anonimo"), "scena 1: ON SCREEN catturato come indicazione");
ok(!s1.speech.toLowerCase().includes("on screen"), "la direzione non finisce nel parlato");

// Il multilinea si ricompone in una battuta sola; le quadre senza etichetta
// (qui non ce ne sono) resterebbero nel parlato.
const s4 = r.scene[3];
ok(s4.durata === 7 && s4.speech.startsWith("Ho costruito un brand"), `scena 4: ${s4.durata}s, «${s4.speech.slice(0, 30)}…»`);
ok(s4.speech.includes("155 imprenditori"), "scena 4: le righe si ricompongono in una battuta");

// I nomi propri col trattino nel testo non rompono il parsing dei tempi.
const s5 = r.scene[4];
ok(s5.durata === 8 && s5.speech.includes("Gymshark"), "scena 5: 8s, il testo coi trattini resta parlato");

// Il blocco sovraccarico viene DICHIARATO, non corretto in silenzio.
const s6 = r.scene[5];
ok(s6.durata === 12, `scena 6: ${s6.durata}s dal timestamp`);
ok(r.avvisi.some((a) => a.includes("Scena 6") && a.includes("parole")), "il sovraccarico parole della scena lunga è dichiarato");

// L'ultima riga non ha timestamp: scena con durata stimata, dichiarata.
const ultima = r.scene[r.scene.length - 1];
ok(ultima.stimata && ultima.speech.startsWith("Guardala"), `l'ultima è stimata (${ultima.stimata}) — «${ultima.speech}»`);
ok(r.avvisi.some((a) => a.includes("senza timestamp")), "la stima è dichiarata negli avvisi");

// I blocchi narrativi (---) sono contati.
ok(new Set(r.scene.map((s) => s.blocco)).size >= 4, `blocchi narrativi distinti: ${new Set(r.scene.map((s) => s.blocco)).size}`);

console.log(ko === 0 ? "tutto ok" : `${ko} falliti`);
console.log(`scene: ${r.scene.length} · durata totale ${r.durataTotale}s · avvisi: ${r.avvisi.length}`);
for (const a of r.avvisi) console.log("  ·", a);
process.exit(ko === 0 ? 0 : 1);
