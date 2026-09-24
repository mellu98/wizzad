// Prove di `lib/studio/riadatta.ts`: cosa attraversa da un testo altrui, e
// i controlli che si contano prima di girare.
//
// `npx tsx scripts/prova-riadatta.ts` dalla cartella dashboard.

import {
  ORIGINI, FORMATI, istruzioni, numeriDi, somiglianza, SOGLIA_COPIA, battute, mancanze,
  controlla, secondiParlato, origine, formato,
} from "../lib/studio/riadatta";
import { durataTesto } from "../lib/studio/lungo";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const loro = "L'87% dei nostri clienti smette di russare in 30 giorni. Il metodo SnoreStop, testato su 10.000 persone. Garanzia 60 giorni.";

sezione("LE ORIGINI DICONO COSA SI PORTA VIA");
{
  prova("quattro origini, id unici", ORIGINI.length === 4 && new Set(ORIGINI.map((o) => o.id)).size === 4);
  prova("un'origine sconosciuta ricade su «diretto», la più prudente", origine("boh").id === "diretto");
  prova("diretto: il formato sì, l'argomento no", /MAI l'argomento/.test(origine("diretto").regole));
  prova("indiretto: l'argomento è la cosa di valore", /argomento è la cosa di valore/.test(origine("indiretto").regole));
  prova("altro settore: solo lo scheletro", /scheletro/.test(origine("altro_settore").regole));
  prova("un testo altrui: i suoi numeri non attraversano", /NON attraversano/.test(istruzioni("diretto", "vsl")));
  prova("un testo nostro: la regola sui numeri altrui non serve", !/NON attraversano/.test(istruzioni("mio", "vsl")));
  prova("il copione è una battuta per riga, senza titoli", /una battuta per riga/.test(istruzioni("mio", "breve")));
  prova("i buchi si dichiarano, non si inventano", /\[MANCA:/.test(istruzioni("indiretto", "vsl")));
  prova("tre formati, e la VSL dura minuti", FORMATI.length === 3 && formato("vsl").secondi![1] >= 180);
}

sezione("I NUMERI");
{
  const n = numeriDi(loro);
  prova("prende la percentuale", n.includes("87%"));
  prova("prende i giorni", n.includes("30 giorni"));
  prova("«10.000» e «10000» sono lo stesso numero", numeriDi("10000 persone").includes("10000 persone") && n.includes("10000 persone"));
  prova("una cifra sola non è un dato («in 3 passi»)", numeriDi("in 3 passi").length === 0);
  prova("il prezzo sì", numeriDi("a soli 49,90 €").some((x) => x.includes("€")));
}

sezione("LA SOMIGLIANZA");
{
  prova("stesso testo → 1", somiglianza(loro, loro) === 1);
  prova("niente in comune → 0", somiglianza("il cane abbaia forte", "domani piove sul mare") === 0);
  prova("la soglia della copia sta fra le due", SOGLIA_COPIA > 0.2 && SOGLIA_COPIA < 0.8);
}

sezione("LE BATTUTE E I BUCHI");
{
  const c = "Russi ogni notte?\n(mostra il bite in mano)\n\nIl nostro bite si adatta in 2 minuti.\nFunziona in [MANCA: quanti giorni, da studio nostro].";
  prova("le indicazioni fra parentesi non sono battute", battute(c).length === 3);
  prova("i buchi si leggono", mancanze(c).length === 1 && mancanze(c)[0].startsWith("quanti giorni"));
}

sezione("I CONTROLLI");
{
  const copia = controlla({ originale: loro, copione: loro, origine: "diretto", formato: "breve" });
  prova("copiare un diretto è un blocco", copia.blocchi.some((b) => /copia/.test(b)));
  prova("…e i suoi numeri passati sono un blocco", copia.numeriPassati.includes("87%"));

  const nostro = "Russi ogni notte e tua moglie dorme sul divano?\nIl nostro bite si modella sui tuoi denti in due minuti.\nProvalo trenta notti: se non funziona, ti ridiamo i soldi.";
  const pulita = controlla({ originale: loro, copione: nostro, origine: "diretto", formato: "breve" });
  prova("una riscrittura vera non blocca", pulita.blocchi.length === 0);

  const conDatoNostro = controlla({
    originale: loro, copione: "Il 87% di chi lo prova non torna indietro.", origine: "diretto", formato: "breve",
    numeriNostri: ["87%"],
  });
  prova("un numero che è anche nella nostra Bibbia non è «suo»", conDatoNostro.numeriPassati.length === 0);

  const mio = controlla({ originale: loro, copione: loro, origine: "mio", formato: "stesso" });
  prova("un testo nostro può tenere i suoi numeri e la sua forma", mio.blocchi.length === 0);

  const corta = controlla({ originale: loro, copione: "Russi? Prova il bite.", origine: "indiretto", formato: "vsl" });
  prova("una VSL da due righe è troppo corta, e lo dice", corta.avvisi.some((a) => /almeno 60/.test(a)));

  const vuota = controlla({ originale: loro, copione: "(solo indicazioni)", origine: "mio", formato: "breve" });
  prova("un copione senza battute è un blocco", vuota.blocchi.length > 0);
}

sezione("LA DURATA");
{
  const cento = Array.from({ length: 150 }, () => "parola").join(" ");
  prova("zero parole, zero secondi", secondiParlato("") === 0);
  prova("la stessa stima del formato lungo, non una seconda", secondiParlato(cento) === durataTesto(cento, "it"));
  prova("il doppio delle parole, circa il doppio del tempo",
    Math.abs(secondiParlato(`${cento} ${cento}`) - 2 * secondiParlato(cento)) <= 0.2);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
