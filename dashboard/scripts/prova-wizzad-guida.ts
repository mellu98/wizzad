// Prove della guida passi 2-4: spunti dalla Libreria, tre angoli, riscrivi,
// fedele o adattata, promesse, B-roll e sottotitoli, prove immagini,
// pop-up «te le creo io», copy dalla Bibbia, freestyle.
//
// `npx tsx scripts/prova-wizzad-guida.ts` dalla cartella dashboard.

import { blocco, bloccoTotale, iniziale, muovi, richiesta, type Mossa, type StatoGuida } from "../lib/wizzad/guida";
import { leggiAngoli, leggiCopy, leggiRiscrittura, promptRiscrivi, proponiMancanti, promptScrivi } from "../lib/wizzad/copy";
import { euroProve, promptProva, PROVE_N } from "../lib/wizzad/prove";
import { preparaAd } from "../lib/wizzad/crea";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const vai = (st: StatoGuida, ...m: Mossa[]) => m.reduce(muovi, st);

const COPY = "Se ti senti sempre in ritardo, non è colpa tua.\nÈ il metodo che è sbagliato.\nProva a cambiare una cosa sola oggi.";
const base = () => vai(iniziale(), { t: "partenza", partenza: "copione" }, { t: "testo", testo: COPY });

sezione("RIFERIMENTI DALLA LIBRERIA (C3)");
{
  const r = (id: number) => ({ id, nome: `clip ${id}`, url: `https://x/${id}.mp4` });
  let s = vai(base(), { t: "avanti" });
  prova("senza materiale si va avanti dal formato", blocco(s) === null);
  s = muovi(s, { t: "riferimento", r: r(1) });
  prova("con del materiale scelto serve dire cosa prenderne", /cosa prendere/i.test(blocco(s) ?? ""));
  s = muovi(s, { t: "spunto", spunto: "sfondo" });
  prova("scelto lo spunto si va avanti", blocco(s) === null);
  prova("al massimo tre riferimenti", [2, 3, 4].reduce((a, i) => muovi(a, { t: "riferimento", r: r(i) }), s).riferimenti.length === 3);
  prova("togliere l'ultimo riferimento azzera gli spunti", muovi(muovi(s, { t: "riferimento", r: r(1) }), { t: "avanti" }).spunti.length === 0);
  prova("lo stesso riferimento due volte si toglie", muovi(s, { t: "riferimento", r: r(1) }).riferimenti.length === 0);
  prova("la richiesta porta gli id e gli spunti", JSON.stringify(richiesta(s).riferimenti) === "[1]" && richiesta(s).spunti.join() === "sfondo");
}

sezione("TRE ANGOLI (C6)");
prova("tre angoli distinti si leggono", leggiAngoli('["Uno","Due","Tre"]').ok);
prova("anche dentro altro testo", leggiAngoli('Ecco:\n["Uno","Due","Tre","Quattro"]').ok);
prova("ne servono tre diversi (doppioni scartati)", !leggiAngoli('["Uno","uno","Due"]').ok);
prova("un angolo che promette guadagni si scarta", !leggiAngoli('["Guadagni 3000 € al mese","Due","Tre"]').ok);
prova("testo non JSON → errore leggibile", (() => { const r = leggiAngoli("boh"); return !r.ok && /leggibile/.test(r.errore); })());
prova("sceglierne uno lo scrive sull'ad", (() => { const s = vai(base(), { t: "angoli", angoli: ["A", "B", "C"] }, { t: "angolo", angolo: "B" }); return s.angolo === "B" && richiesta(s).angolo === "B" && s.angoliProposti.length === 3; })());

sezione("RISCRIVILO TU (C7) E FEDELE O ADATTATA (C8)");
{
  const orig = "Se ti senti sempre in ritardo con tutto, non è colpa tua davvero.";
  prova("più corta: accettata se è più corta", leggiRiscrittura("Sempre in ritardo? Non è colpa tua.", orig, "piu-corto").ok);
  prova("più corta: rifiutata se non lo è", !leggiRiscrittura(orig + " Anzi.", orig, "piu-corto").ok);
  prova("uguale a prima: rifiutata", !leggiRiscrittura(orig, orig, "piu-diretto").ok);
  prova("vuota: rifiutata", !leggiRiscrittura("   ", orig, "piu-semplice").ok);
  prova("le virgolette attorno si tolgono", (() => { const r = leggiRiscrittura("«Non è colpa tua.»", orig, "altro-gancio"); return r.ok && r.testo === "Non è colpa tua."; })());
  prova("«togli la promessa»: se resta la promessa si rifiuta", !leggiRiscrittura("Fatturi 3000 € al mese.", "Guadagni 3000 € al mese.", "senza-promessa").ok);
  prova("«togli la promessa»: senza cifre passa", leggiRiscrittura("Lavori meglio, con meno fatica.", "Guadagni 3000 € al mese.", "senza-promessa").ok);
  const pf = promptRiscrivi({ i: 0, testo: orig }, "piu-corto", { fedelta: "fedele" });
  const pa = promptRiscrivi({ i: 0, testo: orig }, "piu-corto", { fedelta: "adattata", prodotto: "Corso X" });
  prova("fedele: il prompt chiede di restare vicini", /fedele/i.test(pf.system) && !/Prodotto:/.test(pf.user));
  prova("adattata: il prompt porta il prodotto", /Corso X/.test(pa.user) && /nostro prodotto/i.test(pa.system));
  prova("la fedeltà di default è «adattata» e arriva alla richiesta", iniziale().fedelta === "adattata" && richiesta(muovi(base(), { t: "fedelta", fedelta: "fedele" })).fedelta === "fedele");
}

sezione("PROMESSE DI GUADAGNO (C10)");
{
  let s = vai(base(), { t: "avanti" }, { t: "avanti" });
  prova("copy pulito: si va avanti", blocco(s) === null);
  s = muovi(s, { t: "battuta", i: 0, testo: "Guadagni 3000 € al mese lavorando da casa." });
  prova("con una promessa il passo 3 è bloccato", /promessa/i.test(blocco(s) ?? ""));
  s = muovi(s, { t: "battuta", i: 0, testo: "Lavori da casa, con i tuoi tempi, senza correre dietro a tutto il resto." });
  prova("corretta la battuta, si sblocca", blocco(s) === null);
}

sezione("B-ROLL E SOTTOTITOLI (C12, C13)");
{
  const s = iniziale();
  prova("di default: b-roll «solo se serve», sottotitoli accesi", s.broll === "se-serve" && s.sottotitoli === true);
  const t = vai(s, { t: "broll", broll: "ogni-4" }, { t: "sottotitoli", on: false });
  prova("le scelte arrivano alla richiesta", richiesta(t).broll === "ogni-4" && richiesta(t).sottotitoli === false);
}

sezione("LA RICHIESTA ARRIVA ALL'AD (crea.ts)");
{
  const completa = {
    nome: "Prova", formato: "persona-che-parla", battute: COPY.split("\n").map((t) => ({ blocco: "x", testo: t })),
    scelte: { volto: "avatar:1", voce: "Marco", vestito: "Polo blu", luogo: "Ufficio, scrivania", inquadratura: "Mezzo busto" },
    fedelta: "fedele", broll: "nessuno", sottotitoli: false, riferimenti: [3, 4], spunti: ["gancio", "boh"], guida_asset: 9,
  };
  const r = preparaAd(completa, "max");
  prova("l'ad si prepara", r.ok);
  if (r.ok) {
    prova("fedeltà, b-roll e sottotitoli restano sull'ad", r.ad.wizzad.fedelta === "fedele" && r.ad.wizzad.broll === "nessuno" && r.ad.wizzad.sottotitoli === false);
    prova("gli spunti inventati si scartano", r.ad.wizzad.spunti.join() === "gancio" && r.ad.wizzad.riferimenti.join() === "3,4");
    prova("l'immagine scelta viaggia (poi la rotta verifica il brand)", r.ad.guidaAsset === 9);
  }
  prova("materiale senza spunto → rifiutata", !preparaAd({ ...completa, spunti: [] }, "max").ok);
  prova("senza riferimenti gli spunti non restano", (() => { const x = preparaAd({ ...completa, riferimenti: [], spunti: ["gancio"] }, "max"); return x.ok && x.ad.wizzad.spunti.length === 0; })());
  prova("b-roll sconosciuto ricade su «solo se serve»", (() => { const x = preparaAd({ ...completa, broll: "tanti" }, "max"); return x.ok && x.ad.wizzad.broll === "se-serve"; })());
}

sezione("LE QUATTRO IMMAGINI DI PROVA (C15)");
prova("sono quattro", PROVE_N === 4);
prova("il conto è stima × 4, per eccesso al centesimo", euroProve(0.0505) === 0.21 && euroProve(0.05) === 0.2);
{
  const sc = { vestito: "Polo blu", luogo: "Ufficio, scrivania", inquadratura: "Mezzo busto" };
  const p = [0, 1, 2, 3].map((i) => promptProva(sc, "Marco", i));
  prova("le quattro prove sono diverse fra loro", new Set(p).size === 4);
  prova("ogni prova dichiara volto, vestito, luogo e nessuna scritta", p.every((x) => /Marco/.test(x) && /Polo blu/.test(x) && /Ufficio, scrivania/.test(x) && /Nessuna scritta/.test(x)));
}

sezione("IL POP-UP «TE LE CREO IO» (C16)");
{
  const c = [
    { id: "volto", etichetta: "Volto", opzioni: [{ valore: "avatar:2", etichetta: "Anna" }] },
    { id: "luogo", etichetta: "Luogo", opzioni: [{ valore: "Casa, cucina", etichetta: "Casa, cucina" }] },
  ];
  prova("propone una scelta per ogni campo vuoto", proponiMancanti(c, {}).length === 2);
  prova("una scelta già fatta non si tocca", proponiMancanti(c, { volto: "avatar:9" }).map((m) => m.id).join() === "luogo");
  prova("un campo senza opzioni non si propone", proponiMancanti([{ id: "volto", etichetta: "Volto", opzioni: [] }], {}).length === 0);
  prova("ogni proposta dice perché", proponiMancanti(c, {}).every((m) => m.perche.length > 5));
  const s = vai(iniziale(), { t: "scelte", scelte: { luogo: "Casa, cucina" } }, { t: "scelte", scelte: { volto: "avatar:2" } });
  prova("applicare le proposte unisce, non sostituisce", s.scelte.luogo === "Casa, cucina" && s.scelte.volto === "avatar:2");
}

sezione("FORMATO PRONTO, COPY DALLA BIBBIA (B8)");
{
  const s = vai(iniziale(), { t: "partenza", partenza: "formato" }, { t: "avanti" }, { t: "avanti" });
  prova("partendo da un formato il copy nasce vuoto (da scrivere)", s.battute.every((b) => !b.testo));
  const ris = leggiCopy("Gancio che ferma lo scorrimento adesso qui.\nIl problema vero è un altro, e lo sai già.\nProva oggi, ci metti due minuti.", { min: 12, max: 25 });
  prova("il copy dal modello si legge in battute", ris.ok && ris.battute.length === 3);
  prova("rifiutato se promette guadagni", !leggiCopy("Guadagni 5000 € al mese.\nSubito.", { min: 4, max: 25 }).ok);
  prova("rifiutato se troppo lungo per il formato", !leggiCopy(Array(12).fill("Una frase abbastanza lunga che dura un bel po' di secondi detta ad alta voce qui.").join("\n"), { min: 12, max: 25 }).ok);
  prova("rifiutato se una riga sola", !leggiCopy("Una riga sola.", { min: 2, max: 25 }).ok);
  if (ris.ok) {
    const t = muovi(s, { t: "battute", battute: ris.battute });
    prova("applicate le battute il passo si sblocca", blocco(t) === null);
  }
  prova("il prompt dichiara il formato e i secondi", (() => { const p = promptScrivi({ formato: "Persona che parla", secondi: { min: 12, max: 25 }, prodotto: "Scheda" }); return /Persona che parla/.test(p.system) && /12 e 25/.test(p.system) && /Scheda/.test(p.user); })());
  prova("Bibbia vuota: lo dichiara, non inventa", /\[MANCA/.test(promptScrivi({ formato: "x", secondi: { min: 1, max: 9 } }).user));
}

sezione("FREESTYLE (B9)");
{
  let s = vai(iniziale(), { t: "libero", libero: true });
  prova("in libero si salta al passo 4 senza blocchi", muovi(s, { t: "vai", passo: 3 }).passo === 3);
  prova("e le battute nascono lo stesso", muovi(s, { t: "vai", passo: 3 }).battute.length > 0);
  prova("senza libero si resta bloccati al passo 1", muovi(iniziale(), { t: "vai", passo: 3 }).passo === 0);
  prova("in libero crea resta chiuso finché manca qualcosa", !!bloccoTotale(muovi(s, { t: "vai", passo: 3 })));
  const pieno = vai(base(), { t: "libero", libero: true }, { t: "scelte", scelte: { volto: "avatar:1", voce: "Marco", vestito: "Polo blu", luogo: "Ufficio, scrivania", inquadratura: "Mezzo busto" } }, { t: "nome", nome: "Prova" });
  prova("con tutto a posto il blocco totale è nullo", bloccoTotale(pieno) === null);
  prova("la regola delle promesse vale anche in libero", !!bloccoTotale(muovi(muovi(pieno, { t: "vai", passo: 2 }), { t: "battuta", i: 0, testo: "Fatturi 5000 € al mese." })));
}

console.log(`\n${ok} prove ok, ${ko} fallite`);
process.exit(ko === 0 ? 0 : 1);
