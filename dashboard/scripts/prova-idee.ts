// Prove di `lib/studio/idee.ts`: cosa la home propone di ricreare.
//
// `npx tsx scripts/prova-idee.ts` dalla cartella dashboard.

import { angoliDalBanco, angoliDaProporre, adsDaRicreare, cosaPortareVia, origineRiadatta } from "../lib/studio/idee";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

const BANCO = `BANCO ANGOLI — ordinato per forza.

★ 1. DIECI VOLTE MENO DEL DENTISTA — l'angolo principale [famiglia: prezzo-professionale]
- La frase: «Il bite del dentista: 450 € e tre settimane d'attesa. Questo: 44,90 € e arriva dopodomani.» Varianti: «Spendi dieci volte meno.»
- Perché regge: il cliente ha già il preventivo.
- Consapevolezza: soluzione e prodotto. Formato: statica a due colonne, voce fuori campo.

★ 2. PROVA PRIMA DI INVESTIRE (rischio rovesciato) [famiglia: prova-prima]
- La frase: «Non sai se il bite fa per te? Scoprilo con 44,90 €, non con 450.»
- Consapevolezza: soluzione. Formato: native in prima persona.

6. IL CERCHIO ALLA TESTA DEL MATTINO [famiglia: problema-nascosto]
- La frase (terza persona o racconto, MAI «tu hai»): «Si svegliava col cerchio alla testa.»

12. ZERO RISCHIO [famiglia: prova-prima]
- La frase: «Paghi alla consegna.»

ANGOLI SCARTATI E PERCHÉ
- «Morbido rilassa la mascella»: falso.
- 99. NON È UN ANGOLO [famiglia: nemico]

AGGIUNTE DEL 24/09/2026
13. «È LO STRESS, PASSERÀ» [famiglia: nemico]
- La frase: «Lo stress passa. Lo smalto no.»

NUOVI ANGOLI — caccia del 25/09/2026
- [famiglia: tempo] IL PONTE
  La frase: «E stanotte?»
  Formato: statica corta.`;

console.log("\nIL BANCO");
{
  const a = angoliDalBanco(BANCO);
  prova("legge i blocchi numerati e quelli col trattino", a.length === 6);
  prova("il nome è pulito dal tag e dalla coda «l'angolo principale»", a[0].nome === "DIECI VOLTE MENO DEL DENTISTA");
  prova("la famiglia viene dal tag", a[0].famiglia === "prezzo-professionale");
  prova("la frase è la prima fra caporali", a[0].frase === "Il bite del dentista: 450 € e tre settimane d'attesa. Questo: 44,90 € e arriva dopodomani.");
  prova("il formato è quello dichiarato", a[0].formato?.startsWith("statica a due colonne") === true);
  prova("la stella segna i forti", a[0].forte && a[1].forte && !a[2].forte);
  prova("«La frase (nota):» si legge lo stesso", a[2].frase === "Si svegliava col cerchio alla testa.");
  prova("gli scartati non diventano idee", !a.some((x) => x.nome.includes("NON È UN ANGOLO")));
  prova("dopo gli scartati le aggiunte si rileggono", a.some((x) => x.famiglia === "nemico"));
  prova("anche il formato «- [famiglia] NOME» della caccia", a.some((x) => x.nome === "IL PONTE" && x.frase === "E stanotte?"));
  prova("un testo vuoto non dà idee", angoliDalBanco("").length === 0);
}

console.log("\nQUALI PROPORRE");
{
  const p = angoliDaProporre(angoliDalBanco(BANCO), 4);
  prova("al massimo quanti chiesti", p.length === 4);
  prova("prima i forti", p[0].forte && p[1].forte);
  prova("mai due della stessa famiglia finché ce ne sono di diverse", new Set(p.map((x) => x.famiglia)).size === 4);
  prova("«zero rischio» (stessa famiglia di «prova prima») resta fuori", !p.some((x) => x.nome.startsWith("ZERO RISCHIO")));
  const tutti = angoliDaProporre(angoliDalBanco(BANCO), 10);
  prova("se servono, si completa con le famiglie già viste", tutti.some((x) => x.nome.startsWith("ZERO RISCHIO")));
}

console.log("\nLE ADS DA RICREARE");
{
  const ads = [
    { id: 1, relazione: "diretto", giorni: 3, certa: true, attiva: true, corpo: "nuova", url: null },
    { id: 2, relazione: "diretto", giorni: 60, certa: true, attiva: true, corpo: "pilastro", url: null },
    { id: 3, relazione: "indiretto", giorni: 20, certa: false, attiva: true, corpo: null, url: "https://x/y.png" },
    { id: 4, relazione: "diretto", giorni: 45, certa: true, attiva: false, corpo: "spenta lunga", url: null },
    { id: 5, relazione: "diretto", giorni: 2, certa: true, attiva: false, corpo: "spenta presto", url: null },
    { id: 6, relazione: "diretto", giorni: 90, certa: true, attiva: true, corpo: "  ", url: null },
  ];
  const r = adsDaRicreare(ads);
  prova("prima le attive che reggono, la più longeva in testa", r[0].id === 2 && r[1].id === 3);
  prova("poi le attive giovani", r[2].id === 1);
  prova("le spente solo se hanno girato a lungo", r.some((x) => x.id === 4) && !r.some((x) => x.id === 5));
  prova("senza copy né immagine non c'è niente da ricreare", !r.some((x) => x.id === 6));
}

console.log("\nCOSA SI PORTA VIA");
{
  prova("diretto: il formato, mai l'argomento", cosaPortareVia("diretto").includes("mai l'argomento"));
  prova("indiretto: l'argomento", cosaPortareVia("indiretto").includes("argomento"));
  prova("l'origine per Riadatta segue la relazione", origineRiadatta("diretto") === "diretto" && origineRiadatta("riferimento") === "altro_settore");
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
