// Prove di `lib/studio/trascrizione-export.ts`: SRT, VTT e copione dai
// tempi parola per parola.
//
// `npx tsx scripts/prova-trascrizione-export.ts` dalla cartella dashboard.

import {
  nomeParlante, parlanti, turni, righe, srt, vtt, tempoSrt, tempoVtt, testo, minutoSecondo,
  type ParolaTrascritta,
} from "../lib/studio/trascrizione-export";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// Due persone: A parla, B risponde SENZA pausa (è il caso che un taglio al
// respiro da solo non sa separare), poi una risata.
const parole: ParolaTrascritta[] = [
  { testo: "Russavi", da: 0.0, a: 0.4, parlante: "speaker_0" },
  { testo: "anche", da: 0.45, a: 0.7, parlante: "speaker_0" },
  { testo: "tu?", da: 0.75, a: 1.0, parlante: "speaker_0" },
  { testo: "Ogni", da: 1.05, a: 1.3, parlante: "speaker_1" },
  { testo: "notte,", da: 1.35, a: 1.7, parlante: "speaker_1" },
  { testo: "da", da: 1.75, a: 1.85, parlante: "speaker_1" },
  { testo: "anni.", da: 1.9, a: 2.3, parlante: "speaker_1" },
  { testo: "(risata)", da: 2.4, a: 3.0, parlante: "speaker_1", evento: true },
];

sezione("I PARLANTI");
{
  prova("speaker_0 → Parlante 1", nomeParlante("speaker_0") === "Parlante 1");
  prova("il nome dato vince", nomeParlante("speaker_1", { speaker_1: "Marco" }) === "Marco");
  prova("nessun parlante → null, non «Parlante 0»", nomeParlante(null) === null);
  prova("in ordine di presa di parola", parlanti(parole).join(",") === "speaker_0,speaker_1");
  prova("due turni anche senza pausa fra le voci", turni(parole).length === 2);
}

sezione("I TEMPI");
{
  prova("SRT usa la virgola", tempoSrt(62.5) === "00:01:02,500");
  prova("VTT usa il punto", tempoVtt(62.5) === "00:01:02.500");
  prova("le ore ci sono", tempoSrt(3725.04) === "01:02:05,040");
  prova("un tempo negativo non diventa un tempo negativo", tempoSrt(-3) === "00:00:00,000");
  prova("minuto:secondo per il copione", minutoSecondo(83.9) === "01:23");
}

sezione("LE RIGHE");
{
  const rr = righe(parole);
  prova("nessuna riga mescola due parlanti",
    rr.every((r) => r.parlante === "speaker_0" || r.parlante === "speaker_1"));
  prova("la prima riga è di chi apre", rr[0].parlante === "speaker_0" && rr[0].testo.startsWith("Russavi"));
  prova("la risata resta, se non si chiede di toglierla", rr.some((r) => r.testo.includes("(risata)")));
  prova("…e sparisce se gli eventi sono spenti", !righe(parole, { eventi: false }).some((r) => r.testo.includes("(risata)")));
  const strette = righe(parole, { perRiga: 2 });
  prova("perRiga stretto produce più righe", strette.length > rr.length);
}

sezione("SRT E VTT");
{
  const rr = righe(parole, { eventi: false });
  const s = srt(rr, { conParlanti: true, nomi: { speaker_1: "Marco" } });
  prova("SRT numerato da 1", s.startsWith("1\n"));
  prova("SRT con la freccia e i tempi", s.includes("00:00:00,000 --> "));
  prova("SRT col nome dato", s.includes("Marco: "));
  const v = vtt(rr, { conParlanti: true });
  prova("VTT apre con WEBVTT", v.startsWith("WEBVTT\n\n"));
  prova("VTT dice chi parla col tag <v>", v.includes("<v Parlante 1>"));
  const zero = srt([{ da: 5, a: 5, testo: "x", parlante: null }]);
  prova("una riga a durata zero si allunga, non resta invisibile", zero.includes("00:00:05,000 --> 00:00:05,300"));
}

sezione("IL COPIONE");
{
  const t = testo(parole, { eventi: false });
  prova("un paragrafo per turno", t.split("\n\n").length === 2);
  prova("col nome quando i parlanti sono più d'uno", t.startsWith("Parlante 1: Russavi"));
  prova("la punteggiatura resta attaccata", t.includes("notte, da anni."));
  const solo = testo(parole.filter((p) => p.parlante === "speaker_0"));
  prova("un parlante solo → niente nome davanti", solo === "Russavi anche tu?");
  prova("coi tempi, se chiesti", testo(parole, { tempi: true }).startsWith("[00:00] "));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
