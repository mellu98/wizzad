// Le prove dell'interprete a due voci: `npx tsx scripts/prova-dialogo.ts`.
//
// I fixture sono i tre modi in cui un copione di podcast arriva davvero:
// coi nomi delle persone, coi marcatori generici (D:/R:), e senza niente —
// più il caso che rompe tutto se non lo gestisci: la risposta lunga che non
// sta in una clip.
import { leggiDialogo } from "../lib/studio/copione-dialogo";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

// ── 1. Copione coi nomi ──────────────────────────────────────────────────
const CON_NOMI = `
Giulia: Allora Marco, partiamo dall'inizio. Perché la maggior parte delle persone russa?

Marco: Perché quando ti addormenti la mandibola scivola indietro. La lingua segue, e la via aerea si stringe.

Giulia: E le fascette nasali che vendono ovunque?

Marco: Tengono aperto il naso. Ma il problema non è il naso, è la bocca. È come aggiustare la finestra quando il muro sta cedendo.
`;
const a = leggiDialogo(CON_NOMI, {});
ok(a.riconosciuto, "coi nomi deve riconoscere i parlanti");
ok(a.battute.length === 4, `quattro battute, trovate ${a.battute.length}`);
ok(a.nomi.conduce === "Giulia", `conduce chi fa le domande: ${a.nomi.conduce}`);
ok(a.nomi.ospite === "Marco", `ospite: ${a.nomi.ospite}`);
ok(a.battute[0].ruolo === "conduce" && a.battute[1].ruolo === "ospite", "i ruoli si alternano come nel testo");
ok(!a.battute[0].speech.startsWith("Giulia"), "il nome non resta dentro la battuta");

// ── 2. I nomi del progetto vincono sull'euristica ────────────────────────
const b = leggiDialogo(CON_NOMI, { conduce: "Marco", ospite: "Giulia" });
ok(b.nomi.conduce === "Marco", "i nomi degli avatar del progetto comandano");
ok(b.battute[0].ruolo === "ospite", "con i ruoli invertiti la prima battuta è dell'ospite");

// ── 3. Marcatori generici ────────────────────────────────────────────────
const GENERICI = `
D: Quanto ci mette a funzionare?
R: La prima notte. Non è un integratore, è meccanica.
D: E se dormo di lato?
R: Funziona uguale, perché tiene la mandibola e non la posizione.
`;
const c = leggiDialogo(GENERICI, {});
ok(c.riconosciuto, "D:/R: sono marcatori validi");
ok(c.nomi.conduce === "D" && c.nomi.ospite === "R", `D conduce, R risponde: ${c.nomi.conduce}/${c.nomi.ospite}`);

// ── 4. Senza marcatori: non si indovina, si dichiara ─────────────────────
const MUTO = `Il russamento non è un problema di naso.
La mandibola scivola indietro e la via aerea si stringe.
Il bite la tiene avanti tutta la notte.`;
const d = leggiDialogo(MUTO, {});
ok(!d.riconosciuto, "senza marcatori non si attribuisce da soli");
ok(d.battute.length === 0, "senza attribuzione non si producono battute finte");
ok(d.avvisi.length > 0, "e lo si dice");

// ── 5. La risposta lunga si spezza sul confine di frase ──────────────────
const LUNGA = `
Giulia: Spiegamelo bene.

Marco: Il punto è che la mandibola scivola indietro appena i muscoli si rilassano. La lingua segue la mandibola, perché è attaccata lì. La via aerea si stringe e l'aria che passa fa vibrare i tessuti molli. Quel rumore è la vibrazione, non il naso chiuso. Per questo le fascette nasali non cambiano niente. Il bite invece tiene la mandibola avanti di qualche millimetro e la via aerea resta aperta tutta la notte.
`;
const e = leggiDialogo(LUNGA, {});
const pezzi = e.battute.filter((x) => x.ruolo === "ospite");
ok(pezzi.length >= 3, `la risposta lunga diventa più clip: ${pezzi.length}`);
ok(pezzi.every((p) => p.durata <= 15), "nessuna clip supera i 15s del motore");
ok(pezzi.every((p) => p.spezzata), "i pezzi sono marcati come spezzati");
ok(pezzi.every((p) => /[.!?]$/.test(p.speech.trim())), "ogni pezzo finisce a fine frase");
ok(pezzi.map((p) => p.speech).join(" ").includes("tutta la notte"), "non si perde testo per strada");
ok(e.avvisi.some((x) => x.includes("spezzate")), "lo spezzamento è dichiarato");

// ── 6. Timestamp e direzioni visive ──────────────────────────────────────
const RICCO = `
Giulia: [00:00 – 00:06] [ON SCREEN: due sedie, microfoni, luce calda] Bentornati. Oggi parliamo di sonno.
Marco: [00:06 – 00:12] Grazie per l'invito. È un tema che tocca metà della popolazione adulta.
`;
const f = leggiDialogo(RICCO, {});
ok(f.battute[0].durata === 6, `la durata dichiarata vince: ${f.battute[0].durata}`);
ok(f.battute[0].stimata === false, "e non è marcata come stimata");
ok(!!f.battute[0].indicazione?.includes("microfoni"), "la direzione visiva esce dal parlato");
ok(!f.battute[0].speech.includes("ON SCREEN"), "e non resta nella battuta");
ok(f.battute[0].speech.startsWith("Bentornati"), `battuta pulita: ${f.battute[0].speech.slice(0, 20)}`);
ok(f.durataTotale === 12, `durata totale 12s, calcolata ${f.durataTotale}`);

// ── 7. Una frase col due punti non è un parlante ─────────────────────────
const TRAPPOLA = `
Giulia: Il punto è questo: nessuno dorme bene con la bocca aperta.
Marco: Esatto.
`;
const g = leggiDialogo(TRAPPOLA, {});
ok(g.battute.length === 2, `due battute, non tre: ${g.battute.length}`);
ok(g.battute[0].speech.includes("Il punto è questo"), "la frase col due punti resta intera");

// ── Un'etichetta non e' un nome ──────────────────────────────────────────
// «Reason number one:» e' un titolo di paragrafo, non un parlante: letto come
// nome produceva cinque persone in un'ad a una voce.
// Scritto come si scrive un copione a una voce: un blocco per idea, righe
// vuote in mezzo.
const LISTICLE = `Intervistatore: The problem with ONYX? It works too well.

Reason number one: you love waking up with a sore jaw.
If you enjoy that, ONYX isn't for you.

Reason number two: you enjoy funding your dentist.

Anna: A night guard's job is to take the damage.
`;
const l2 = leggiDialogo(LISTICLE, { conduce: "Intervistatore", ospite: "Anna" });
ok(l2.riconosciuto, "a due voci: si legge lo stesso");
ok(!l2.avvisi.some((a) => a.includes("Parlanti trovati")), `nessun terzo parlante inventato: ${l2.avvisi.join(" | ")}`);
ok(l2.battute.every((b) => b.nome === null || b.nome === "Intervistatore" || b.nome === "Anna"), "i nomi sono solo quelli dati");

// ── Uno in campo: il copione e' dell'ospite ───────────────────────────────
const s1 = leggiDialogo(LISTICLE, { conduce: "Intervistatore", ospite: "Anna" }, { singolo: true });
ok(s1.riconosciuto, "nel singolo si legge sempre: non c'e' niente da inferire");
ok(s1.battute.filter((b) => b.ruolo === "conduce").length === 1, `una sola domanda fuori campo, quella marcata: ${s1.battute.filter((b) => b.ruolo === "conduce").length}`);
ok(s1.battute.filter((b) => b.ruolo === "ospite").length === 3, `tutto il resto e' di chi risponde, un blocco per battuta: ${s1.battute.filter((b) => b.ruolo === "ospite").length}`);
ok(s1.battute[1].speech.includes("isn't for you"), "due righe dello stesso blocco restano una battuta");
ok(s1.avvisi.some((a) => a.includes("Uno in campo")), "e lo dice");

const s2 = leggiDialogo("Just me talking.\nFor a while.\n", { ospite: "Anna" }, { singolo: true });
ok(s2.riconosciuto && s2.battute.every((b) => b.ruolo === "ospite"), "senza marcatori: monologo dell'ospite, mai il modello");
ok(s2.avvisi.some((a) => a.includes("Intervistatore:")), "dice come marcare le domande, se ci sono");

const s3 = leggiDialogo("D: perche' succede?\nR: perche' la mandibola scivola.\n", {}, { singolo: true });
ok(s3.battute[0].ruolo === "conduce" && s3.battute[1].ruolo === "ospite", "i marcatori generici valgono anche nel singolo");

console.log(ko === 0 ? "OK — tutte le prove passate" : `${ko} prove fallite`);
process.exit(ko === 0 ? 0 : 1);
