// Prove di `lib/studio/silenzi.ts`: dove si taglia un parlato.
//
// `npx tsx scripts/prova-silenzi.ts` dalla cartella dashboard.
//
// Da qui esce quali secondi del girato spariscono. Nessuno di questi errori
// si vede prima del render: un taglio mezzo decimo più in là mangia una
// parola, una scritta non rimappata compare sulla frase sbagliata, e ci si
// accorge di entrambi guardando l'MP4 — cioè dopo aver pagato tutte le clip.

import { PEZZO_MIN, togliIBuchi, applicaStrette, SOGLIA, RESPIRO, MINIMO, type Parola } from "../lib/studio/silenzi";
import type { Montaggio } from "../lib/studio/montaggio";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const quasi = (a: number, b: number, e = 0.02) => Math.abs(a - b) <= e;
const sezione = (t: string) => console.log(`\n${t}`);

const p = (testo: string, da: number, a: number): Parola => ({ testo, da, a });

sezione("SENZA PAROLE NON SI TAGLIA");
{
  const r = togliIBuchi([], { durata: 8 });
  prova("nessuna parola: nessun pezzo, e la durata resta quella", r.pezzi.length === 0 && r.tolti === 0 && r.durata_dopo === 8);
  // È la regola che tiene onesto tutto il resto: senza trascrizione non si
  // sa DOVE sta il silenzio, si sa solo che ci sarebbe del parlato. Chi
  // chiama deve dire «manca», non tagliare a stima.
  const soloSpazi = togliIBuchi([p("  ", 1, 2)], { durata: 8 });
  prova("parole vuote non contano come parlato", soloSpazi.pezzi.length === 0);
}

sezione("IL RITMO DEL PARLATO NON È UN BUCO");
{
  // Tre parole con mezzo secondo fra l'una e l'altra: è punteggiatura.
  const parole = [p("uno", 0, 0.6), p("due", 1.1, 1.7), p("tre", 2.2, 2.8)];
  const r = togliIBuchi(parole, { durata: 2.8 });
  prova(`pause da 0,5s (sotto SOGLIA ${SOGLIA}) restano: nessun taglio`, r.tagli === 0 && quasi(r.tolti, 0));
  prova("con una pausa sola si resta con un pezzo solo", r.pezzi.length <= 1);
}

sezione("IL BUCO NEL MEZZO SI TOGLIE, MA NON TUTTO");
{
  // Due secondi di niente fra due frasi.
  const parole = [p("prima", 0, 1), p("frase", 1, 1.6), p("seconda", 3.6, 4.2), p("frase", 4.2, 4.8)];
  const r = togliIBuchi(parole, { durata: 4.8 });
  prova("il buco da 2s diventa due pezzi", r.pezzi.length === 2 && r.tagli === 1);
  // 2s di buco − 0,18 per lato = 1,64 tolti; restano 0,36 di respiro.
  prova(`si tolgono ${r.tolti}s e non 2: il respiro (${RESPIRO}s per lato) resta`,
    quasi(r.tolti, 2 - RESPIRO * 2, 0.03));
  prova("il primo pezzo finisce dopo l'ultima parola, non su di essa",
    r.pezzi[0].a > 1.6 && r.pezzi[0].a <= 1.6 + RESPIRO + 0.01);
  prova("il secondo pezzo comincia prima della parola dopo, non su di essa",
    r.pezzi[1].da < 3.6 && r.pezzi[1].da >= 3.6 - RESPIRO - 0.01);
  prova("la somma dei pezzi è la durata meno quello che si è tolto",
    quasi(r.durata_dopo, r.durata_prima - r.tolti));
}

sezione("OGNI PEZZO PORTA LE SUE PAROLE, NON LA BATTUTA INTERA");
{
  const parole = [p("prima", 0, 1), p("frase", 1, 1.6), p("seconda", 3.6, 4.2), p("frase", 4.2, 4.8)];
  const r = togliIBuchi(parole, { durata: 4.8 });
  prova("il primo pezzo dice solo la prima frase", r.pezzi[0].parlato === "prima frase");
  prova("il secondo pezzo dice solo la seconda", r.pezzi[1].parlato === "seconda frase");
  prova("nessuna parola si perde per strada",
    r.pezzi.map((x) => x.parlato).join(" ").split(/\s+/).length === parole.length);
}

sezione("TESTA E CODA SI BUTTANO: LÌ NON C'È NIENTE DA SEPARARE");
{
  // Tre secondi prima della prima parola e tre dopo l'ultima.
  const parole = [p("ciao", 3, 3.6), p("mondo", 3.6, 4.2)];
  const r = togliIBuchi(parole, { durata: 7.2 });
  prova("un pezzo solo: testa e coda non sono uno stacco", r.pezzi.length === 1 && r.tagli === 0);
  prova("comincia poco prima della prima parola", quasi(r.pezzi[0].da, 3 - RESPIRO, 0.03));
  prova("finisce poco dopo l'ultima", quasi(r.pezzi[0].a, 4.2 + RESPIRO, 0.03));
  prova(`di 7,2s ne restano circa ${(1.2 + RESPIRO * 2).toFixed(2)}`, quasi(r.durata_dopo, 1.2 + RESPIRO * 2, 0.05));
}

sezione("UN TAGLIO CHE NON VALE UNO STACCO NON SI FA");
{
  // Buco da 0,9s: sopra soglia, ma tolti i due respiri resta poco.
  const parole = [p("uno", 0, 0.5), p("due", 1.4, 1.9)];
  const r = togliIBuchi(parole, { durata: 1.9, minimo: 0.6, pezzoMin: 0 });
  prova(`0,9s − 2×${RESPIRO} = 0,54 < minimo 0,6: si lascia`, r.tagli === 0 && r.lasciati === 1);
  const r2 = togliIBuchi(parole, { durata: 1.9, minimo: MINIMO, pezzoMin: 0 });
  prova("con il minimo dichiarato (0,25) invece si taglia", r2.tagli === 1);
}

sezione("LE SOGLIE SONO MANOPOLE, E CAMBIANO IL CONTO");
{
  const parole = [p("uno", 0, 0.5), p("due", 1.3, 1.8), p("tre", 2.6, 3.1)];
  const stretto = togliIBuchi(parole, { durata: 3.1, soglia: 0.3, pezzoMin: 0 });
  const largo = togliIBuchi(parole, { durata: 3.1, soglia: 1.2, pezzoMin: 0 });
  prova("con la soglia bassa si taglia di più", stretto.tolti > largo.tolti);
  prova("con la soglia alta non si taglia niente nel mezzo", largo.tagli === 0);
}

// ─────────────────────────────────────────────────────────────
// Il montaggio

sezione("UN PEZZO DA MEZZO SECONDO NON SI LASCIA DA SOLO");
{
  // Il caso vero del podcast: una frase lunga, una pausa, e in fondo alla
  // clip una parola sola («Onyx») che resterebbe un lampo fra due stacchi.
  const parole = [p("If", 1.44, 1.6), p("you", 1.62, 1.8), p("enjoy", 1.82, 8.58), p("Onyx", 9.66, 9.9)];
  const r = togliIBuchi(parole, { durata: 10 });
  prova("il taglio che isolerebbe la parola non si fa", r.pezzi.length === 1 && r.tagli === 0);
  prova("e si dichiara fra i buchi lasciati", r.lasciati >= 1);
  prova("la testa si toglie lo stesso (la coda da 0,1s è sotto soglia: resta)", quasi(r.pezzi[0].da, 1.44 - RESPIRO, 0.03) && quasi(r.pezzi[0].a, 10, 0.01));
  const lungo = togliIBuchi([p("uno", 0.2, 2.0), p("due", 3.0, 4.2)], { durata: 4.4 });
  prova("due pezzi lunghi il taglio lo tengono", lungo.pezzi.length === 2);
  prova(`la soglia è dichiarata: ${PEZZO_MIN}s`, PEZZO_MIN === 0.8);
}

// ─────────────────────────────────────────────────────────────

const scene = [{ id: 1, duration_s: 10 }, { id: 2, duration_s: 6 }];
const mont = (segmenti: Montaggio["segmenti"], overlay: Montaggio["overlay"] = []): Montaggio =>
  ({ versione: 1, segmenti, overlay, sottotitoli: true });

sezione("UN SEGMENTO DIVENTA N");
{
  const m = mont([{ tipo: "scena", scena_id: 1 }, { tipo: "scena", scena_id: 2 }]);
  const r = applicaStrette(m, { 1: [{ da: 0, a: 3, parlato: "prima" }, { da: 6, a: 9, parlato: "poi" }] }, scene);
  prova("la scena 1 si spezza in due, la 2 resta intera", r.segmenti_dopo === 3 && r.scene_strette === 1);
  const uno = r.montaggio.segmenti[0];
  prova("il primo pezzo porta il suo taglio e il suo parlato",
    uno.tipo === "scena" && uno.da === 0 && uno.a === 3 && uno.parlato === "prima");
  prova("la scena senza pezzi non viene toccata",
    JSON.stringify(r.montaggio.segmenti[2]) === JSON.stringify({ tipo: "scena", scena_id: 2 }));
}

sezione("IL TAGLIO DI UNA PERSONA VINCE");
{
  // Qualcuno ha già deciso: di questa clip si usa solo da 2 a 5.
  const m = mont([{ tipo: "scena", scena_id: 1, da: 2, a: 5 }]);
  const r = applicaStrette(m, { 1: [{ da: 0, a: 3, parlato: "a" }, { da: 6, a: 9, parlato: "b" }] }, scene);
  prova("resta un pezzo solo: quello fuori dalla finestra si butta", r.montaggio.segmenti.length === 1);
  const uno = r.montaggio.segmenti[0];
  prova("e sta dentro la finestra scelta a mano", uno.tipo === "scena" && uno.da === 2 && uno.a === 3);
}

sezione("UNA CLIP MUTA NON HA BUCHI DI VOCE");
{
  const m = mont([{ tipo: "scena", scena_id: 1, muta: true }]);
  const r = applicaStrette(m, { 1: [{ da: 0, a: 3, parlato: "" }] }, scene);
  prova("non si tocca", r.scene_strette === 0 && r.montaggio.segmenti.length === 1);
}

sezione("UNO STACCO IN PIÙ SENZA UN SECONDO IN MENO NON SI FA");
{
  const m = mont([{ tipo: "scena", scena_id: 2 }]);
  // I pezzi coprono tutta la clip: spezzarla non guadagna niente.
  const r = applicaStrette(m, { 2: [{ da: 0, a: 3, parlato: "a" }, { da: 3, a: 6, parlato: "b" }] }, scene);
  prova("il segmento resta uno", r.montaggio.segmenti.length === 1 && r.scene_strette === 0);
}

sezione("LE SCRITTE RESTANO ATTACCATE AL LORO MOMENTO");
{
  // Scena 1 (10s) + scena 2 (6s). Della prima restano 4s: tutto ciò che
  // veniva dopo si sposta indietro di 6.
  const m = mont(
    [{ tipo: "scena", scena_id: 1 }, { tipo: "scena", scena_id: 2 }],
    [
      { testo: "sulla prima", da: 2, a: 4, pos: "basso" },
      { testo: "sulla seconda", da: 12, a: 14, pos: "basso" },
    ],
  );
  const r = applicaStrette(m, { 1: [{ da: 0, a: 2, parlato: "a" }, { da: 8, a: 10, parlato: "b" }] }, scene);
  const [a, b] = r.montaggio.overlay;
  prova("la scritta dentro la clip stretta si comprime con lei", a.da < 2.01 && a.a <= 4 && a.a > a.da);
  prova("la scritta della clip DOPO si sposta indietro di quanto si è tolto",
    quasi(b.da, 12 - 6, 0.05) && quasi(b.a, 14 - 6, 0.05));
  prova("nessuna scritta finisce oltre il video accorciato",
    r.montaggio.overlay.every((o) => o.a <= 10.01));
  prova("nessuna scritta si riduce a un lampo", r.montaggio.overlay.every((o) => o.a - o.da >= 0.5));
}

sezione("UNA CARD DI TESTO NON SI ACCORCIA");
{
  const m = mont([{ tipo: "testo", testo: "tre numeri", durata: 3 }, { tipo: "scena", scena_id: 1 }]);
  const r = applicaStrette(m, { 1: [{ da: 0, a: 4, parlato: "a" }] }, scene);
  prova("la card resta identica", JSON.stringify(r.montaggio.segmenti[0]) === JSON.stringify(m.segmenti[0]));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
