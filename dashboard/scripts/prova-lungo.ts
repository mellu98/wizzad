// Prove di `lib/studio/lungo.ts`: il formato lungo.
//
// `npx tsx scripts/prova-lungo.ts` dalla cartella dashboard.
//
// Qui si decide quante spine si mandano in lavorazione e dove si taglia un
// copione da quattro minuti. Sbagliare costa due cose diverse: uno spezzone
// tagliato a metà frase è un file da rifare (e una spina si paga al minuto),
// una copertura nel posto sbagliato è un'ad che chi guarda abbandona senza
// che nessun numero lo dica prima.

import {
  beat, durataTesto, pianoLungo, doveCoprire, beatAllIstante,
  BEAT_MIN_S, BEAT_MAX_S, FACCIA_MAX_S, APERTURA_FACCIA_S,
} from "../lib/studio/lungo";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

/** Un paragrafo di N parole, così le durate sono controllabili. */
const par = (n: number, tag = "parola") => Array.from({ length: n }, (_, i) => `${tag}${i}`).join(" ") + ".";

sezione("QUANTO DURA UN TESTO");
{
  prova("un testo vuoto dura zero", durataTesto("") === 0 && durataTesto("   ") === 0);
  prova("35 parole stanno in circa dieci secondi", Math.abs(durataTesto(par(35)) - 10) <= 1.5);
  prova("il doppio delle parole dura circa il doppio",
    Math.abs(durataTesto(par(70)) - durataTesto(par(35)) * 2) <= 1.5);
  // La lingua cambia la densità: è la ragione per cui il campo esiste.
  prova("una lingua diversa non dà per forza lo stesso numero",
    durataTesto(par(35), "de") > 0 && durataTesto(par(35), "en") > 0);
}

sezione("I CONFINI CHE HAI SCRITTO TU VALGONO");
{
  const copione = [par(30, "a"), par(30, "b"), par(30, "c")].join("\n\n");
  const b = beat(copione);
  prova("tre paragrafi diventano tre beat", b.length === 3);
  prova("nell'ordine del copione", b[0].n === 1 && b[2].n === 3 && b[0].testo.includes("a0"));
  prova("le finestre si susseguono senza buchi",
    b[0].da === 0 && Math.abs(b[0].a - b[1].da) < 0.01 && Math.abs(b[1].a - b[2].da) < 0.01);
  prova("le parole sono contate davvero", b[0].parole === 30);
}

sezione("QUELLO CHE NON STA IN PIEDI DA SOLO SI ACCORPA");
{
  // Due parole non sono un beat: sono una riga.
  const copione = [par(30, "a"), "Sì.", par(30, "c")].join("\n\n");
  const b = beat(copione);
  prova(`la riga da una parola sparisce come beat (min ${BEAT_MIN_S}s)`, b.length === 2);
  prova("…ma il suo testo non si perde", b.some((x) => x.testo.includes("Sì.")));
  const coda = beat([par(30, "a"), "Punto."].join("\n\n"));
  prova("anche in coda si accorpa all'indietro invece di restare orfana",
    coda.length === 1 && coda[0].testo.includes("Punto."));
}

sezione("UN PARAGRAFO TROPPO LUNGO SI SPEZZA SULLE FRASI");
{
  const lungo = Array.from({ length: 12 }, (_, i) => par(20, `f${i}`)).join(" ");
  const b = beat(lungo);
  prova(`nessun beat supera il massimo (${BEAT_MAX_S}s)`, b.every((x) => x.secondi <= BEAT_MAX_S + 0.6));
  prova("ne escono più di uno", b.length > 1);
  prova("nessun beat comincia a metà frase",
    b.every((x) => /^[A-Za-z0-9«"]/.test(x.testo.trim())));
  prova("nessuna parola si perde per strada",
    b.map((x) => x.parole).reduce((a, c) => a + c, 0) === lungo.split(/\s+/).filter(Boolean).length);
}

sezione("IL PIANO SI GUARDA PRIMA DI PAGARE");
{
  const copione = Array.from({ length: 8 }, (_, i) => par(60, `p${i}`)).join("\n\n");
  const p = pianoLungo(copione, { euroAlMinuto: 0.6, limiteS: 300 });
  prova("dice quanto dura e quante parole sono", p.secondi > 100 && p.parole === 8 * 60);
  prova("il costo viene dal parametro, non da una costante",
    Math.abs(p.costo - Math.round((p.secondi / 60) * 0.6 * 100) / 100) < 0.001);
  const caro = pianoLungo(copione, { euroAlMinuto: 1.2, limiteS: 300 });
  prova("raddoppiando il prezzo al minuto raddoppia il conto", Math.abs(caro.costo - p.costo * 2) < 0.02);
  prova("un copione vuoto lo dichiara invece di costare zero in silenzio",
    pianoLungo("", { euroAlMinuto: 0.6, limiteS: 300 }).avvisi.some((a) => /vuoto/i.test(a)));
}

sezione("IL TETTO PER RENDER SPEZZA AI CONFINI DEI BEAT");
{
  const copione = Array.from({ length: 10 }, (_, i) => par(60, `p${i}`)).join("\n\n");
  const p = pianoLungo(copione, { euroAlMinuto: 0.6, limiteS: 60 });
  prova("più spine quando il copione sfora", p.spezzoni.length > 1);
  prova("…e lo dice", p.avvisi.some((a) => /spine/i.test(a)));
  prova("nessuno spezzone supera il tetto", p.spezzoni.every((s) => s.secondi <= 60 + 0.6));
  prova("ogni beat sta in uno spezzone e uno solo",
    p.spezzoni.flatMap((s) => s.beat).sort((a, b) => a - b).join(",") === p.beat.map((b) => b.n).join(","));
  prova("il testo di uno spezzone è quello dei suoi beat",
    p.spezzoni.every((s) => s.beat.every((n) => s.testo.includes(p.beat[n - 1].testo))));
  // Un beat che da solo non ci sta: si dichiara, non si tronca.
  const enorme = pianoLungo(par(400), { euroAlMinuto: 0.6, limiteS: 30 });
  prova("un beat più lungo del tetto diventa un avviso, non un taglio",
    enorme.avvisi.some((a) => /supera il tetto/i.test(a)));
}

sezione("DOVE SI COPRE — E DOVE NON SI COPRE MAI");
{
  const copione = Array.from({ length: 12 }, (_, i) => par(60, `p${i}`)).join("\n\n");
  const b = beat(copione);
  const c = doveCoprire(b);
  prova("qualche copertura la propone", c.length > 0);
  prova(`l'apertura resta la faccia (primi ${APERTURA_FACCIA_S}s)`,
    c.every((x) => b[x.beat - 1].a > APERTURA_FACCIA_S));
  prova("la chiusura resta la faccia", c.every((x) => x.beat !== b.length));
  prova("mai due coperture di fila",
    c.every((x, i) => i === 0 || x.beat - c[i - 1].beat > 1));
  prova("ogni copertura porta il suo motivo", c.every((x) => x.motivo.length > 10));
  // La soglia è una manopola, e si vede che lo è.
  const fitte = doveCoprire(b, { facciaMax: 8 });
  const rade = doveCoprire(b, { facciaMax: 120 });
  prova(`con la soglia bassa se ne propongono di più (default ${FACCIA_MAX_S}s)`, fitte.length > rade.length);
  // Sopra la durata dell'ad intera non c'è nessun punto in cui il volto sia
  // stato in campo «troppo»: la funzione non ne propone per abitudine.
  const durata = b[b.length - 1].a;
  prova("con una soglia oltre la durata dell'ad non se ne propone nessuna",
    doveCoprire(b, { facciaMax: durata + 10 }).length === 0);
}

sezione("UN'AD CORTA NON SI COPRE");
{
  const b = beat([par(20, "a"), par(20, "b")].join("\n\n"));
  prova("due beat brevi: nessuna copertura, è tutta apertura e chiusura", doveCoprire(b).length === 0);
}

sezione("DA UN ISTANTE AL SUO BEAT");
{
  const b = beat(Array.from({ length: 4 }, (_, i) => par(35, `p${i}`)).join("\n\n"));
  prova("l'istante zero è il primo beat", beatAllIstante(b, 0)?.n === 1);
  prova("un istante dentro il secondo beat è il secondo",
    beatAllIstante(b, (b[1].da + b[1].a) / 2)?.n === 2);
  prova("oltre la fine si resta sull'ultimo, non su null",
    beatAllIstante(b, 99999)?.n === b.length);
  prova("senza beat non si inventa niente", beatAllIstante([], 3) === null);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
