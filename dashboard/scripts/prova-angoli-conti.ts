// Prove di `lib/bibbia/angoli-conti.ts`: famiglie di angoli e rapporti di prezzo.
//
// `npx tsx scripts/prova-angoli-conti.ts` dalla cartella dashboard.

import { FAMIGLIE, famiglia, copertura, controllaRapporti, importi } from "../lib/bibbia/angoli-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nLE FAMIGLIE");
{
  prova("almeno dodici famiglie", FAMIGLIE.length >= 12);
  prova("id unici", new Set(FAMIGLIE.map((f) => f.id)).size === FAMIGLIE.length);
  prova("id in minuscolo col trattino (si citano come tag)", FAMIGLIE.every((f) => /^[a-z]+(-[a-z]+)*$/.test(f.id)));
  prova("la prima è il prezzo contro il professionista: è quella che mancava", FAMIGLIE[0].id === "prezzo-professionale");
  prova("ognuna dice cosa serve per andare in onda", FAMIGLIE.every((f) => f.prova.length > 15));
  prova("ognuna è una domanda, non un'etichetta", FAMIGLIE.every((f) => f.domanda.trim().endsWith("?")));
  prova("ognuna dichiara a chi parla", FAMIGLIE.every((f) => f.consapevolezza.length > 0));
  prova("c'è almeno una famiglia per il pubblico ignaro", FAMIGLIE.some((f) => f.consapevolezza.includes("ignaro")));
  prova("famiglia() trova per id", famiglia("tempo")?.nome.includes("tre settimane") === true && famiglia("boh") === null);
}

console.log("\nLA COPERTURA");
{
  const testo = "- [famiglia: prezzo-professionale] Dieci volte meno\n- [famiglia: tempo] Stanotte\n- [famiglia: inventata] X";
  const c = copertura(testo);
  prova("conta le famiglie citate col tag", c.presenti.join(",") === "prezzo-professionale,tempo");
  prova("un tag inventato non conta", !c.presenti.includes("inventata"));
  prova("le mancanti sono tutte le altre, in ordine di catalogo", c.mancanti.length === FAMIGLIE.length - 2 && c.mancanti[0] === "prova-prima");
  prova("il tag non distingue maiuscole", copertura("[Famiglia: TEMPO]").presenti.includes("tempo"));
  prova("un testo senza tag non copre niente", copertura("solo prosa").presenti.length === 0);
}

console.log("\nGLI IMPORTI");
{
  prova("450 € e € 44,90", importi("Il dentista 450 €, questo € 44,90").join("|") === "450|44.9");
  prova("1.300 € con il punto delle migliaia", importi("una capsula fino a 1.300 €")[0] === 1300);
  prova("«euro» scritto per esteso", importi("costa 51 euro in farmacia")[0] === 51);
  prova("i numeri senza valuta non sono importi", importi("3 settimane e 60 notti").length === 0);
}

console.log("\nI RAPPORTI");
{
  prova("dieci volte: 450 € contro 44,90 € torna", controllaRapporti("Spendi dieci volte meno: 450 € contro 44,90 €").length === 0);
  const r = controllaRapporti("Spendi dieci volte meno: 400 € contro 54,90 €");
  prova("dieci volte con 400 € e 54,90 € NON torna (sono 7,3)", r.length === 1 && r[0].calcolato === 7.3);
  prova("il rilievo dice il numero vero", r[0]?.motivo.includes("7,3") === true);
  prova("anche in cifre: «10 volte meno»", controllaRapporti("10 volte meno: 450 € / 45 €").length === 0);
  const senza = controllaRapporti("Costa dieci volte meno del dentista");
  prova("un rapporto senza importi si segnala: non si può verificare", senza.length === 1 && senza[0].calcolato === null);
  prova("una riga senza «volte» non si giudica", controllaRapporti("450 € contro 44,90 €").length === 0);
  prova("la tolleranza lascia passare 9,5 per «dieci»", controllaRapporti("dieci volte meno: 427,50 € contro 45 €").length === 0);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
