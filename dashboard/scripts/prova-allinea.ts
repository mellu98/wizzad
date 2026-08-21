// L'allineamento è quello che taglia l'audio: se sbaglia, la clip dice una
// cosa e l'immagine ne mostra un'altra. Si verifica riproducendolo.

import { allinea, type Parola, type Battuta } from "../lib/voce/allinea";

let falliti = 0;
const ok = (c: boolean, msg: string) => { if (!c) { falliti++; console.log(`  ✕ ${msg}`); } else console.log(`  ✓ ${msg}`); };

// Una lettura vera: le parole arrivano da Scribe con i loro tempi.
function parlato(frasi: string[], daSec = 0, secPerParola = 0.4): Parola[] {
  const out: Parola[] = [];
  let t = daSec;
  for (const f of frasi) {
    for (const w of f.split(" ")) {
      out.push({ testo: w, da: Number(t.toFixed(2)), a: Number((t + secPerParola).toFixed(2)) });
      t += secPerParola;
    }
    t += 0.5; // la pausa fra una battuta e l'altra
  }
  return out;
}

console.log("\n1. Lettura pulita, tre battute");
{
  const frasi = [
    "Ti sei mai svegliato più stanco di quando sei andato a letto",
    "Il problema non e il materasso e la mandibola che scivola indietro",
    "Provalo trenta notti o ti ridiamo tutto",
  ];
  const battute: Battuta[] = frasi.map((f, i) => ({ id: i + 1, idx: i + 1, speech: f }));
  const tagli = allinea(parlato(frasi), battute);
  ok(tagli.length === 3, "tre tagli per tre battute");
  ok(tagli.every((t) => t.aggancio >= 0.9), `aggancio alto ovunque (${tagli.map((t) => t.aggancio).join(", ")})`);
  ok(tagli.every((t) => !t.incerto), "nessun taglio incerto");
  ok(tagli[0].a <= tagli[1].da + 0.01 && tagli[1].a <= tagli[2].da + 0.01, "i tagli non si accavallano");
  ok(tagli[0].da < 0.01, "il primo parte da zero");
}

console.log("\n2. Chi legge non è un robot: parole saltate e intruse");
{
  const copione = [
    "Ti sei mai svegliato più stanco di quando sei andato a letto",
    "Il problema non e il materasso e la mandibola che scivola indietro",
  ];
  const letto = [
    "ehm ti sei mai svegliato piu stanco di quando sei andato a letto",       // un «ehm» in più
    "il problema non e il materasso cioe e la mandibola che scivola indietro", // un «cioè» in più
  ];
  const battute: Battuta[] = copione.map((f, i) => ({ id: i + 1, idx: i + 1, speech: f }));
  const tagli = allinea(parlato(letto), battute);
  ok(tagli.length === 2, "due tagli");
  ok(tagli.every((t) => t.aggancio >= 0.85), `aggancio regge alle intruse (${tagli.map((t) => t.aggancio).join(", ")})`);
  ok(tagli.every((t) => !t.incerto), "nessun taglio dichiarato incerto");
}

console.log("\n3. Battute che si somigliano: l'ordine tiene");
{
  const frasi = [
    "Non funziona perche il metodo e sbagliato",
    "Non funziona perche nessuno te lo ha detto",
    "Funziona solo se lo fai ogni giorno",
  ];
  const battute: Battuta[] = frasi.map((f, i) => ({ id: i + 1, idx: i + 1, speech: f }));
  const tagli = allinea(parlato(frasi), battute);
  ok(tagli[0].a <= tagli[1].da + 0.01, "la prima finisce prima che cominci la seconda");
  ok(tagli[1].da < tagli[2].da, "la seconda viene prima della terza");
  ok(tagli.every((t) => t.aggancio >= 0.9), "nessuna confusione fra frasi simili");
}

console.log("\n4. Una battuta letta male: si dichiara incerta");
{
  const battute: Battuta[] = [
    { id: 1, idx: 1, speech: "Ti sei mai svegliato più stanco di quando sei andato a letto" },
    { id: 2, idx: 2, speech: "Il meccanismo brevettato agisce sulla via aerea superiore" },
  ];
  // La seconda battuta non è stata letta: al suo posto c'è altro.
  const letto = parlato([
    "ti sei mai svegliato piu stanco di quando sei andato a letto",
    "vabbe questa parte non la leggo adesso passo oltre grazie",
  ]);
  const tagli = allinea(letto, battute);
  ok(tagli[0].aggancio >= 0.9 && !tagli[0].incerto, "la prima resta buona");
  ok(tagli[1].incerto, `la seconda è dichiarata incerta (aggancio ${tagli[1].aggancio})`);
}

console.log("\n5. Casi limite");
{
  ok(allinea([], [{ id: 1, idx: 1, speech: "ciao" }]).length === 0, "nessuna parola: nessun taglio inventato");
  ok(allinea(parlato(["ciao"]), []).length === 0, "nessuna battuta: nessun taglio");
  const vuota = allinea(parlato(["ciao come stai"]), [{ id: 1, idx: 1, speech: "   " }]);
  ok(vuota[0].incerto, "battuta senza testo: incerta, non azzardata");
}

console.log(falliti === 0 ? "\ntutto ok\n" : `\n${falliti} PROVE FALLITE\n`);
process.exit(falliti === 0 ? 0 : 1);
