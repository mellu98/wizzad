// Prove di `lib/studio/modelli-input.ts`: cosa arriva davvero al fornitore.

import { costruisciInput, durataAmmessa, motoreSilenzioso, type ModelloInput } from "../lib/studio/modelli-input";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const kling: ModelloInput = {
  ref_field: "image_urls", ref_max: 2, duration_field: "duration", duration_as_text: true,
  duration_min: 3, duration_max: 15,
  extra: { mode: "std", sound: true, multi_shots: false, audio_field: "sound" },
};
const wan: ModelloInput = {
  ref_field: "image_urls", ref_max: 1, duration_field: "duration", duration_as_text: true,
  duration_min: 5, duration_max: 15,
  extra: { resolution: "720p", audio: false, audio_field: "audio", duration_values: ["5", "10", "15"] },
};
const senzaInterruttore: ModelloInput = {
  ref_field: "image_url", ref_max: 1, duration_field: "duration", duration_as_text: true,
  duration_min: 6, duration_max: 10, extra: { resolution: "768P" },
};

sezione("L'AUDIO NATIVO SI PAGA SOLO DOVE SI SENTE");
prova("senza indicazione vale il default del catalogo (Kling: sound true)",
  costruisciInput(kling, { prompt: "p" }).input.sound === true);
prova("una clip muta spegne l'audio nativo",
  costruisciInput(kling, { prompt: "p", audioNativo: false }).input.sound === false);
prova("una clip che parla e resta nativa lo tiene acceso",
  costruisciInput(kling, { prompt: "p", audioNativo: true }).input.sound === true);
prova("il nome del campo lo dice il catalogo: su Wan è «audio»",
  costruisciInput(wan, { prompt: "p", audioNativo: true }).input.audio === true);
prova("un motore senza interruttore dichiarato non riceve nessun campo inventato",
  !("sound" in costruisciInput(senzaInterruttore, { prompt: "p", audioNativo: false }).input)
  && !("audio" in costruisciInput(senzaInterruttore, { prompt: "p", audioNativo: false }).input));
prova("i metadati nostri (audio_field, duration_values, seed_field) non partono verso il fornitore",
  (() => { const i = costruisciInput(wan, { prompt: "p", durata: 5 }).input; return !("audio_field" in i) && !("duration_values" in i) && !("seed_field" in i); })());

sezione("LE DURATE AMMESSE — CHI PARLA NON SI TAGLIA, CHI TACE NON SI ALLUNGA");
prova("Wan, clip che parla: 8 secondi diventano «10», la prima che copre la battuta",
  costruisciInput(wan, { prompt: "p", durata: 8, parla: true }).input.duration === "10");
prova("Wan, clip MUTA: 8 secondi diventano «10» perché 10 è più vicino di 5",
  costruisciInput(wan, { prompt: "p", durata: 8, parla: false }).input.duration === "10");
prova("Wan, clip MUTA: 6 secondi scendono a «5» — quattro secondi in più il modello li inventa",
  costruisciInput(wan, { prompt: "p", durata: 6, parla: false }).input.duration === "5");
prova("Wan, clip che PARLA: 6 secondi salgono a «10» — una battuta non si taglia",
  costruisciInput(wan, { prompt: "p", durata: 6, parla: true }).input.duration === "10");
prova("Wan, clip MUTA: 11 secondi scendono a «10», non salgono a 15",
  costruisciInput(wan, { prompt: "p", durata: 11, parla: false }).input.duration === "10");
prova("senza dire niente si assume che parli: il comportamento di prima non cambia da solo",
  costruisciInput(wan, { prompt: "p", durata: 6 }).input.duration === "10");
prova("a parità di distanza si scende (7,5 fra 5 e 10 → 5)",
  durataAmmessa([5, 10, 15], 7.5, false) === 5);
prova("Wan: 5 secondi restano «5»",
  costruisciInput(wan, { prompt: "p", durata: 5 }).input.duration === "5");
prova("Wan: oltre l'ultima ammessa si prende l'ultima (15), parli o no",
  costruisciInput(wan, { prompt: "p", durata: 30, parla: true }).input.duration === "15"
  && costruisciInput(wan, { prompt: "p", durata: 30, parla: false }).input.duration === "15");
prova("senza durate ammesse resta il taglio min/max di prima (Kling 30 → 15)",
  costruisciInput(kling, { prompt: "p", durata: 30 }).input.duration === "15");
prova("Hailuo: 5 secondi salgono al minimo 6",
  costruisciInput(senzaInterruttore, { prompt: "p", durata: 5 }).input.duration === "6");

sezione("I RIFERIMENTI");
{
  const r = costruisciInput(kling, { prompt: "p", riferimenti: ["a", "b", "c"] });
  prova("si tagliano al massimo del motore e le scartate si contano",
    (r.input.image_urls as string[]).length === 2 && r.riferimentiIgnorati === 1);
}

sezione("IL MOTORE SILENZIOSO");
{
  const wanC = { id: 164, model_id: "wan/2-6-flash-image-to-video", label: "Wan 2.6 Flash", enabled: true, extra: { ruolo: "silenzioso" } };
  const klingC = { id: 131, model_id: "kling-3.0/video", label: "Kling 3.0", enabled: true, extra: { sound: true } };
  const cat = [klingC, wanC];
  prova("scena muta senza modello scelto → il motore silenzioso, col motivo",
    (() => { const r = motoreSilenzioso({ parla: false, inserto: false, scelto: false, candidati: cat }); return r.usa && r.modello.id === 164 && /senza parlato/.test(r.motivo); })());
  prova("inserto b-roll → silenzioso anche se la scena madre parla",
    (() => { const r = motoreSilenzioso({ parla: true, inserto: true, scelto: false, candidati: cat }); return r.usa && /inserto/.test(r.motivo); })());
  prova("una clip che parla resta sul motore che parla (anche se sarà doppiata)",
    !motoreSilenzioso({ parla: true, inserto: false, scelto: false, candidati: cat }).usa);
  prova("un modello scelto sull'ad non si scavalca mai",
    !motoreSilenzioso({ parla: false, inserto: false, scelto: true, candidati: cat }).usa);
  prova("il candidato spento non conta",
    !motoreSilenzioso({ parla: false, inserto: false, scelto: false, candidati: [klingC, { ...wanC, enabled: false }] }).usa);
  prova("il ruolo lo dice il catalogo, non l'id: senza «ruolo» nessun motore è silenzioso",
    !motoreSilenzioso({ parla: false, inserto: false, scelto: false, candidati: [klingC, { ...wanC, extra: {} }] }).usa);
  prova("con un personaggio in campo il motore da un quinto non si prende: il volto deriva",
    (() => { const r = motoreSilenzioso({ parla: false, inserto: false, scelto: false, identita: true, candidati: cat }); return !r.usa && /personaggio/.test(r.motivo); })());
  prova("un inserto resta silenzioso anche con l'identità: in un b-roll il volto non si eredita",
    motoreSilenzioso({ parla: false, inserto: true, scelto: false, identita: true, candidati: cat }).usa);
  prova("senza personaggio (prodotto, anatomia) il silenzioso resta la scelta giusta",
    motoreSilenzioso({ parla: false, inserto: false, scelto: false, identita: false, candidati: cat }).usa);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
