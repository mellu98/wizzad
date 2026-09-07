// Prove di `lib/studio/testo-immagine.ts`: cosa si sistema da solo e cosa no.

import { normalizzaPerImmagine, rischiTesto, istruzioneAccenti } from "../lib/studio/testo-immagine";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("LA PUNTEGGIATURA TIPOGRAFICA SI NORMALIZZA");
prova("l'apostrofo curvo diventa dritto",
  normalizzaPerImmagine("L’ad che funziona") === "L'ad che funziona");
prova("le virgolette curve diventano dritte",
  normalizzaPerImmagine("“basta”") === '"basta"');
prova("i caporali diventano virgolette dritte",
  normalizzaPerImmagine("«basta»") === '"basta"');
prova("i puntini di sospensione diventano tre punti",
  normalizzaPerImmagine("aspetta…") === "aspetta...");
prova("il trattino lungo diventa un trattino",
  normalizzaPerImmagine("54,90 — stanotte") === "54,90 - stanotte");
prova("lo spazio unificatore diventa uno spazio normale",
  normalizzaPerImmagine("54,90 €") === "54,90 €");
prova("gli spazi a larghezza zero spariscono",
  normalizzaPerImmagine("pre​zzo") === "prezzo");

sezione("GLI ACCENTI NON SI TOCCANO");
prova("«perché» resta «perché», non diventa «perche'»",
  normalizzaPerImmagine("perché") === "perché");
prova("una parola accentata resta identica",
  normalizzaPerImmagine("Città, però, più") === "Città, però, più");
prova("gli accenti vengono elencati per il prompt",
  istruzioneAccenti(["perché", "più"]).includes("é") && istruzioneAccenti(["perché", "più"]).includes("ù"));
prova("senza accenti non si aggiunge nessuna riga al prompt",
  istruzioneAccenti(["stop grinding tonight"]) === "");
prova("l'elenco non ripete lo stesso accento due volte",
  (istruzioneAccenti(["perché perché perché"]).match(/é/g) ?? []).length === 1);

sezione("L'AVVISO DICE COSA È SUCCESSO");
{
  const r = rischiTesto("L’unico bite che ti dice cosa NON fa — perché");
  prova("il testo torna già pronto per il prompt", r.testo === "L'unico bite che ti dice cosa NON fa - perché");
  prova("dichiara le sostituzioni fatte", r.sostituiti.length === 2);
  prova("dichiara gli accenti rimasti", r.accenti.join("") === "é");
  prova("e li racconta in una riga sola", !!r.avviso && r.avviso.includes("accenti"));
}
{
  const r = rischiTesto("Stop grinding tonight");
  prova("un testo senza insidie non produce avvisi", r.avviso === null);
  prova("…e non viene toccato", r.testo === "Stop grinding tonight");
}
{
  // Il caso che conta: un hook copiato da un documento porta l'apostrofo
  // curvo senza che nessuno l'abbia digitato.
  const r = rischiTesto("  Non è l’età.  È il bruxismo.  ");
  prova("gli spazi doppi si chiudono", r.testo === "Non è l'età. È il bruxismo.");
  prova("l'accento maiuscolo È viene contato", r.accenti.includes("È"));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
