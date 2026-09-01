/**
 * Le prove dell'advertorial.
 *
 * `npx tsx scripts/prova-advertorial.ts`. Nessun database.
 *
 * Ogni controllo che FERMA corrisponde a un difetto che, letto sulla pagina
 * finita, costa una riscrittura intera: la colpa addosso al lettore, la
 * guarigione dal primo giorno, il prezzo scritto prima dell'ancora.
 */

import {
  BEATS, ORDINE, controlla, voce, pubblicabile, beatById,
  PAROLE_MIN, PAROLE_MAX, TESTIMONI, type Pezzo,
} from "../lib/studio/advertorial";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);
const ha = (rs: { regola: string }[], frammento: string) => rs.some((r) => r.regola.includes(frammento));

// Un pezzo minimo ma sano, da cui rompere una cosa per volta.
const riempi = (n: number) => "parola ".repeat(n).trim();
const SANO: Pezzo = {
  hook: "Quello che nessuno racconta di chi non dorme.",
  situazione: `Erano le 3:20 di notte e mi sono ritrovato in cucina a bere acqua per non svegliare mia moglie. ${riempi(230)}`,
  fallimenti: `Ho provato i cerotti nasali per 4 mesi, 32 euro buttati. Ho comprato 2 cuscini nuovi. ${riempi(260)}`,
  radice: `Il vero motivo per cui non funzionava niente e' un altro, e nessuno me lo aveva mai spiegato. ${riempi(230)}`,
  meccanismo: `Lavora su 3 punti insieme, a 42 gradi, per 15 minuti. ${riempi(280)}`,
  prova: `La prima settimana e' cambiato poco. Alla seconda settimana mia moglie ha dormito tutta la notte. Dopo 30 giorni ${riempi(260)}`,
  obiezioni: [
    'Marco, 51 anni, camionista: "pensavo fosse la solita cosa".',
    'Giulia, 38 anni, infermiera: "lo uso da 3 mesi".',
    'Renzo, 67 anni, pensionato: "mio figlio me lo ha regalato".',
    'Sara, 44 anni, insegnante: "il mio dentista non lo sapeva".',
    'Piero, 29 anni, programmatore: "russavo da sempre".',
    riempi(210),
  ].join("\n"),
  scarsita: `Il dentista mi aveva chiesto 900 euro. La clinica del sonno 1400 euro. Questo costa 79 euro. ${riempi(150)}`,
  cta: `C'e' la garanzia di 60 giorni, rimborso senza domande. ${riempi(120)}`,
  commenti: [
    "Anna: e' arrivato in ritardo di 3 giorni ma funziona davvero.",
    "Luca: lo uso da un mese e mia moglie ha smesso di darmi gomitate.",
    "Rita: all'inizio non ci credevo per niente, poi mi sono ricreduta.",
    "Gino: quanto ci mette ad arrivare di solito?",
    "Elsa: a me 7 giorni lavorativi, ordinato dal sito loro.",
  ].join("\n"),
};

sezione("LA STRUTTURA");
prova("dieci beat, in ordine", BEATS.length === 10 && BEATS.every((b, i) => b.n === i + 1));
prova("l'ordine e' quello dei beat", ORDINE.length === 10 && ORDINE[0] === "hook" && ORDINE[9] === "commenti");
prova("ognuno dichiara l'errore tipico", BEATS.every((b) => b.errore.length > 30));
prova("i pesi coprono il pezzo", (() => {
  const max = BEATS.reduce((s, b) => s + b.peso[1], 0);
  const min = BEATS.reduce((s, b) => s + b.peso[0], 0);
  return min < 1 && max > 1; // c'e' spazio per bilanciare, non una somma rigida
})());
prova("un beat inesistente non viene inventato", beatById("boh") === null);

sezione("IL PEZZO SANO PASSA");
{
  const r = controlla(SANO);
  prova("nessun rilievo che ferma", pubblicabile(r));
  if (!pubblicabile(r)) console.log(r.filter((x) => x.gravita === "ferma").map((x) => `      → ${x.regola}: ${x.cosa}`).join("\n"));
}

sezione("BEAT MANCANTI — un anello vuoto non si nota leggendo");
{
  const senza = { ...SANO };
  delete senza.radice;
  delete senza.commenti;
  const r = controlla(senza);
  prova("mancare due beat ferma", !pubblicabile(r));
  prova("e li nomina tutti e due", r.some((x) => x.cosa.includes("Causa profonda") && x.cosa.includes("Sezione commenti")));
}

sezione("BEAT 4 — la colpa si toglie di dosso, non si dà");
{
  const r = controlla({ ...SANO, radice: "Il vero motivo e' che non ti sei impegnato abbastanza. " + riempi(200) });
  prova("la colpa al lettore ferma", ha(r.filter((x) => x.gravita === "ferma"), "colpa"));
  const s = controlla({ ...SANO, radice: "Succede e basta a tante persone. " + riempi(220) });
  prova("senza una frase causale avvisa", ha(s, "causa"));
  prova("ma non ferma: e' un difetto, non un danno", pubblicabile(s));
}

sezione("BEAT 5 — un meccanismo senza numeri e' una promessa travestita");
{
  const r = controlla({ ...SANO, meccanismo: "Agisce in profondita' con una tecnologia avanzata. " + riempi(260) });
  prova("zero numeri ferma", ha(r.filter((x) => x.gravita === "ferma"), "specificità"));
  const uno = controlla({ ...SANO, meccanismo: "Lavora su 3 punti. " + riempi(270) });
  prova("un numero solo non basta ancora", ha(uno.filter((x) => x.gravita === "ferma"), "specificità"));
}

sezione("BEAT 6 — la guarigione immediata fa crollare tutta la pagina");
{
  const r = controlla({ ...SANO, prova: "Dal primo giorno mia moglie ha dormito. " + riempi(250) });
  prova("risolvere subito ferma", ha(r.filter((x) => x.gravita === "ferma"), "troppo veloce"));
  const senzaTempo = controlla({ ...SANO, prova: "Le cose sono migliorate parecchio per tutti. " + riempi(250) });
  prova("senza linea del tempo avvisa", ha(senzaTempo, "linea del tempo"));
}

sezione("BEAT 8 — il prezzo senza metro non significa niente");
{
  // Il caso vero: si scrive il proprio prezzo e basta. Una volta letto, non
  // si puo' piu' ancorare.
  const r = controlla({ ...SANO, scarsita: "Oggi costa 79 euro invece del solito. " + riempi(140) });
  prova("un prezzo solo ferma", ha(r.filter((x) => x.gravita === "ferma"), "ancoraggio"));
  const zero = controlla({ ...SANO, scarsita: "Ne restano pochi pezzi in magazzino. " + riempi(140) });
  prova("nessun prezzo avvisa e non ferma", ha(zero, "beat 8 · prezzo") && pubblicabile(zero));
  prova("due prezzi vanno bene", pubblicabile(controlla(SANO)));
}

sezione("BEAT 7 e 10 — le persone devono essere diverse, i commenti non tutti entusiasti");
{
  const r = controlla({ ...SANO, obiezioni: 'Marco: "bene". Marco: "molto bene". ' + riempi(220) });
  prova("pochi testimoni distinti avvisa", ha(r, "testimoni"));
  prova("la soglia e' cinque, come le obiezioni", TESTIMONI === 5);

  const lodi = controlla({
    ...SANO,
    commenti: ["Anna: perfetto.", "Luca: bellissimo.", "Rita: lo consiglio.", "Gino: fantastico.", "Elsa: ottimo prodotto."].join("\n"),
  });
  prova("un muro di lodi avvisa", ha(lodi, "troppo entusiasti"));
}

sezione("LA VOCE — le stesse regole della nativa, perche' e' la stessa persona");
{
  prova("i numeri a lettere si segnalano", ha(voce("ho aspettato tre settimane"), "numeri a lettere"));
  prova("i trattini lunghi si segnalano", ha(voce("era finita — davvero finita"), "trattini"));
  prova("le frasi mozze si segnalano", ha(voce("Basta. Finito. Mai piu'."), "frasi mozze"));
  prova("una frase mozza sola non basta", !ha(voce("Basta. Poi ho ricominciato a dormire bene la notte."), "frasi mozze"));
}

sezione("LA LUNGHEZZA");
{
  const corto: Pezzo = Object.fromEntries(ORDINE.map((id) => [id, "riga breve."])) as Pezzo;
  prova("un pezzo corto avvisa", ha(controlla(corto), "lunghezza"));
  prova("le bande sono dichiarate", PAROLE_MIN === 2000 && PAROLE_MAX === 3500);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
