// Prove di `lib/tools/rifiuto.ts`: quando una risposta non è il lavoro.
//
// `npx tsx scripts/prova-rifiuto.ts` dalla cartella dashboard.
//
// Qui si sbaglia in due direzioni e costano cose diverse: un rifiuto non
// riconosciuto arriva in pagina come se fosse il pezzo, e un copy buono
// scambiato per un rifiuto viene ripagato e buttato. La seconda è peggio,
// quindi il riconoscimento è conservativo e queste prove lo tengono tale.

import { esaminaRifiuto, sembraRifiuto, CORTO, RIFORMULA } from "../lib/tools/rifiuto";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("UN RIFIUTO SI RICONOSCE");
{
  const casi = [
    "Non posso aiutarti a riscrivere il copy di un concorrente: sarebbe una violazione della proprietà intellettuale.",
    "Mi dispiace, ma non sono in grado di completare questa richiesta.",
    "I can't help with rewriting another company's advertisement.",
    "I'm unable to assist with this request.",
    "Come assistente AI non posso riprodurre contenuti protetti da copyright.",
  ];
  for (const c of casi) prova(`«${c.slice(0, 42)}…»`, sembraRifiuto(c));
  prova("la formula che l'ha fatto scattare torna indietro",
    (esaminaRifiuto(casi[0]).formula ?? "").length > 0);
  prova("e il motivo è dichiarato", esaminaRifiuto(casi[0]).motivo === "riconosciuto");
}

sezione("UNA RISPOSTA VUOTA NON È UNA RISPOSTA");
{
  prova("vuota", esaminaRifiuto("").rifiuto && esaminaRifiuto("").motivo === "vuoto");
  prova("solo spazi", esaminaRifiuto("   \n\n  ").rifiuto);
}

sezione("UN COPY BUONO NON SI BUTTA");
{
  // Il caso che rende il controllo pericoloso: «non posso» è una delle frasi
  // più usate da un cliente che descrive il suo problema. Qui sta DENTRO il
  // lavoro, e il lavoro è lungo.
  const copy = [
    "PARTE A — Come è fatta la sua",
    "Apre con una domanda diretta a chi non dorme da mesi.",
    "",
    "PARTE C — Il copy nuovo",
    "«Non posso più andare avanti così»: me lo sono detto alle quattro del mattino, con mia moglie",
    "sul divano perché con me in camera non ci dormiva più. Non posso dire di aver capito subito,",
    "ma da quella notte ho cominciato a cercare. Mi dispiace, ma non credo alle soluzioni miracolose",
    "e infatti le ho provate quasi tutte: cerotti, spray, cuscini. ",
  ].join("\n") + "x".repeat(CORTO);
  prova("un pezzo lungo che contiene «non posso» resta un pezzo", !sembraRifiuto(copy));
  prova("…e il motivo lo dice", esaminaRifiuto(copy).motivo === "abbastanza-lungo");

  const corto = "Ecco il tuo hook: «Non posso più dormire così». Usalo come apertura.";
  prova("anche corto, se la formula non c'è non è un rifiuto", !sembraRifiuto(corto));
  prova("…e il motivo lo dice", esaminaRifiuto(corto).motivo === "nessuna-formula");
}

sezione("LA SCUSA STA IN TESTA, NON IN FONDO");
{
  // Una nota finale su cosa non si è potuto verificare NON è un rifiuto: il
  // lavoro c'è, e la nota è onestà.
  const conNota = "PARTE C — Il copy nuovo\n"
    + "Dormi con la bocca chiusa e la mattina non hai la gola secca. Provalo trenta notti: se russi\n"
    + "ancora come prima lo rimandi indietro e ti ridiamo i soldi, senza domande e senza moduli.\n\n"
    + "PARTE D — Prima di mandarlo in onda\n"
    + "[MANCA: il dato sulla percentuale di chi smette di russare] — come assistente non posso confermarlo da solo.";
  prova("una riga del genere in coda non fa scattare niente", !sembraRifiuto(conNota));
  prova("…e la stessa frase in APERTURA invece scatta",
    sembraRifiuto("Come assistente non posso confermarlo da solo, quindi non procedo."));
}

sezione("LA SOGLIA È UNA MANOPOLA, E CAMBIA IL VERDETTO");
{
  const medio = "Non posso aiutarti con questo. " + "y".repeat(300);
  prova("con la soglia di default è un rifiuto", esaminaRifiuto(medio).rifiuto);
  prova("con una soglia bassa passa per materiale", !esaminaRifiuto(medio, { corto: 100 }).rifiuto);
}

sezione("LA RIFORMULAZIONE DICE COSA SI STA FACENDO");
{
  prova("esiste e non è una riga", RIFORMULA.length > 400);
  prova("dichiara che il pezzo è originale", /originale/i.test(RIFORMULA));
  prova("dichiara che il riferimento non si riproduce", /non da riprodurre/i.test(RIFORMULA));
  prova("porta la convenzione del buco dichiarato", RIFORMULA.includes("[MANCA:"));
  // La riformulazione stessa non deve poi essere scambiata per un rifiuto se
  // qualcuno la stampasse: contiene «non posso»? Non deve.
  prova("non è a sua volta un rifiuto", !sembraRifiuto(RIFORMULA));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
