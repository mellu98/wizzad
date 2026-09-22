// Prove di `lib/studio/heygen-costo.ts`: quanto consuma HeyGen.
//
// `npx tsx scripts/prova-heygen-costo.ts` dalla cartella dashboard.
//
// Questo file decide quanto si prenota sul tetto PRIMA di mandare in
// lavorazione una spina. Sbagliare al ribasso non fallisce con un errore: il
// tetto non ferma niente e il conto del fornitore si scopre a fine mese.

import {
  TARIFFE, tariffa, motorePerSpina, creditiVideo, euroVideo, euroAlMinuto,
  CREDITI_CREAZIONE_AVATAR, type MotoreHeygen,
} from "../lib/studio/heygen-costo";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const quasi = (a: number | null, b: number, e = 0.011) => a != null && Math.abs(a - b) <= e;
const sezione = (t: string) => console.log(`\n${t}`);

/** Il credito HeyGen: 0,50 $ al cambio 1,10 già usato nel listino per KIE. */
const EUR_CREDITO = 0.5 / 1.1;

sezione("LA TABELLA È QUELLA DEL FORNITORE");
{
  prova("nessun id ripetuto", new Set(TARIFFE.map((t) => t.id)).size === TARIFFE.length);
  prova("ogni tariffa ha un numero positivo", TARIFFE.every((t) => t.creditiAlSecondo > 0));
  prova("ogni tariffa dice dove si usa, o perché no", TARIFFE.every((t) => t.dove.length > 20));
  prova("un id che non esiste torna null, non una tariffa a caso",
    tariffa("inventato" as MotoreHeygen) === null);
  prova("creare un avatar è una tantum, non al secondo", CREDITI_CREAZIONE_AVATAR === 1);
}

sezione("I NUMERI PUBBLICATI TORNANO");
{
  // HeyGen pubblica Avatar V come «0,05 $ al secondo — 3 $ al minuto».
  // 0,1 crediti/s × 0,50 $ = 0,05 $/s. È il controllo che tiene onesta la
  // tabella: se qualcuno tocca una riga, questo conto smette di tornare.
  prova("Avatar V: 3 $ al minuto", Math.abs(creditiVideo(60, "avatar_v") * 0.5 - 3) < 0.01);
  prova("Avatar IV costa come Avatar V",
    creditiVideo(60, "avatar_iv") === creditiVideo(60, "avatar_v"));
  prova("lo studio avatar è ~0,50 $ al minuto",
    Math.abs(creditiVideo(60, "avatar_iii_studio") * 0.5 - 0.5) < 0.02);
  prova("il talking photo è ~1,30 $ al minuto",
    Math.abs(creditiVideo(60, "avatar_iii_foto") * 0.5 - 1.3) < 0.02);
  // Il rapporto è il numero che conta davvero per una stima: sei volte.
  const rapporto = creditiVideo(60, "avatar_iv") / creditiVideo(60, "avatar_iii_studio");
  prova(`Avatar IV costa ${rapporto.toFixed(1)}× lo studio avatar`, rapporto > 5.5 && rapporto < 6.5);
  prova("la voce da testo è praticamente gratis",
    creditiVideo(60, "tts") * 0.5 < 0.02);
}

sezione("QUALE MOTORE USA UNA SPINA");
{
  prova("un avatar del catalogo → studio", motorePerSpina("avatar") === "avatar_iii_studio");
  prova("un talking photo → foto", motorePerSpina("foto") === "avatar_iii_foto");
  // Il default conta: è quello che si prenota quando il campo non arriva, e
  // deve essere quello che il codice chiama davvero.
  prova("senza dichiarazione si assume lo studio avatar, che è quello che Jarvis chiama",
    motorePerSpina(undefined) === "avatar_iii_studio");
}

sezione("I SECONDI SI ARROTONDANO PER ECCESSO");
{
  prova("182,3 s si pagano come 183", creditiVideo(182.3, "avatar_v") === creditiVideo(183, "avatar_v"));
  prova("…e non come 182", creditiVideo(182.3, "avatar_v") > creditiVideo(182, "avatar_v"));
  prova("zero secondi non costano niente", creditiVideo(0, "avatar_v") === 0);
  prova("una durata negativa non produce un credito negativo", creditiVideo(-10, "avatar_v") === 0);
}

sezione("SENZA PREZZO NON SI INVENTA UN COSTO");
{
  prova("prezzo del credito assente → null, non zero", euroVideo(60, "avatar_v", null) === null);
  prova("prezzo zero → null: uno zero è un costo, e sarebbe falso", euroVideo(60, "avatar_v", 0) === null);
  prova("col prezzo, il conto esce", quasi(euroVideo(60, "avatar_v", EUR_CREDITO), 3 / 1.1, 0.02));
}

sezione("IL CONTO DI UNA VSL VERA");
{
  // Quattro minuti: la lunghezza tipica del formato per cui HeyGen è stato
  // integrato.
  const studio = euroAlMinuto("avatar_iii_studio", EUR_CREDITO)! * 4;
  const foto = euroAlMinuto("avatar_iii_foto", EUR_CREDITO)! * 4;
  const iv = euroAlMinuto("avatar_iv", EUR_CREDITO)! * 4;
  prova(`4 minuti con lo studio avatar: ${studio.toFixed(2)} €`, studio > 1.5 && studio < 2);
  prova(`4 minuti con un talking photo: ${foto.toFixed(2)} €`, foto > 4.5 && foto < 5);
  prova(`4 minuti con Avatar IV: ${iv.toFixed(2)} €`, iv > 10 && iv < 12);
  prova("l'ordine è quello: studio < foto < IV", studio < foto && foto < iv);
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
