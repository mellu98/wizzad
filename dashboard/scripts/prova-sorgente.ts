// Prove della sorgente di un'ad: link e riconoscimento del formato.
// `npx tsx scripts/prova-sorgente.ts` dalla cartella dashboard.
import { leggiLink, riconosciFormato } from "../lib/wizzad/sorgente";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const L = (u: string) => leggiLink(u);

console.log("\nI LINK");
const yt = L("https://www.youtube.com/watch?v=GQeaC8HBlTU&t=3s");
prova("YouTube watch: id", yt.ok && yt.tipo === "youtube" && yt.id === "GQeaC8HBlTU");
prova("youtu.be", (() => { const x = L("https://youtu.be/GQeaC8HBlTU?si=a"); return x.ok && x.id === "GQeaC8HBlTU"; })());
prova("Shorts", (() => { const x = L("https://www.youtube.com/shorts/abcDEF12345"); return x.ok && x.tipo === "youtube" && x.id === "abcDEF12345"; })());
prova("YouTube senza video è rifiutato", !L("https://www.youtube.com/@max").ok);
prova("reel di Instagram", (() => { const x = L("https://www.instagram.com/reel/Dgej7adArc7/"); return x.ok && x.tipo === "instagram" && x.id === "Dgej7adArc7"; })());
prova("profilo di Instagram rifiutato", !L("https://www.instagram.com/mirror.production/").ok);
prova("TikTok con id", (() => { const x = L("https://www.tiktok.com/@a/video/7123456789"); return x.ok && x.tipo === "tiktok" && x.id === "7123456789"; })());
prova("Libreria inserzioni: riconosciuta e NON trascrivibile", (() => { const x = L("https://www.facebook.com/ads/library/?id=123"); return x.ok && x.tipo === "adlibrary" && !x.trascrivibile && x.id === "123"; })());
prova("file mp4 diretto", (() => { const x = L("https://x.it/a/b.mp4?v=1"); return x.ok && x.tipo === "file"; })());
prova("senza https si completa", L("youtu.be/GQeaC8HBlTU").ok);
prova("vuoto, testo e protocolli strani rifiutati", !L("").ok && !L("ciao").ok && !L("javascript:alert(1)").ok && !L("ftp://a.it/x.mp4").ok);

console.log("\nIL FORMATO");
const corto = "Uso questo gestionale da un mese e ti dico com'è andata. Prima perdevo ore, adesso no. Provalo anche tu.";
const a1 = riconosciFormato(corto, { durata: 22, parlanti: 1, lingua: "it" });
prova("una voce sola di 22 s → Persona che parla, attivo", a1.proposte[0].formato === "persona-che-parla" && a1.proposte[0].attivo);
prova("non è una scelta sicura (solo durata)", !a1.sicura);
const a2 = riconosciFormato("Marco: Come hai fatto?\nAnna: Ho cambiato metodo.", { durata: 30, parlanti: 2, lingua: "it" });
prova("due voci → Podcast, sicuro", a2.proposte[0].formato === "podcast" && a2.sicura);
const a3 = riconosciFormato("parole ".repeat(400), { durata: 240, parlanti: 1, lingua: "it" });
prova("240 s → VSL", a3.proposte[0].formato === "vsl");
prova("una VSL non propone Persona che parla", !a3.proposte.some((p) => p.formato === "persona-che-parla"));
const a4 = riconosciFormato("Loro ti fanno pagare tutto. Noi no. Il nostro metodo è chiaro.", { durata: 25, parlanti: 1, lingua: "it" });
prova("«loro… noi» → Noi contro loro", a4.proposte.some((p) => p.formato === "noi-contro-loro") && a4.sicura);
const a5 = riconosciFormato("Ti mostro cosa è arrivato oggi: ho aperto il pacco ed è fantastico.", { durata: 20, parlanti: 1, lingua: "it" });
prova("«ti mostro… ho aperto il pacco» → UGC", a5.proposte[0].formato === "ugc-realistico");
prova("massimo tre proposte, nessun doppione", [a1, a2, a3, a4, a5].every((a) => a.proposte.length >= 1 && a.proposte.length <= 3 && new Set(a.proposte.map((p) => p.formato)).size === a.proposte.length));
prova("ogni proposta è un formato che esiste", [a1, a2, a3, a4, a5].every((a) => a.proposte.every((p) => p.nome.length > 2)));
prova("lingua: en non è italiano, it sì", !riconosciFormato("hello", { durata: 10, parlanti: 1, lingua: "en" }).italiano && a1.italiano);
prova("senza durata si stima dalle parole", riconosciFormato("parole ".repeat(500), { durata: null, parlanti: null, lingua: "it" }).proposte[0].formato === "vsl");

console.log(`\n${ok} passate, ${ko} fallite`);
process.exit(ko === 0 ? 0 : 1);
