/**
 * Le prove delle inquadrature del podcast.
 *
 * `npx tsx scripts/prova-podcast-inquadrature.ts`. Nessun database.
 *
 * La regola dei 180 gradi va scritta nel prompt, o il modello disegna le due
 * camere dallo stesso lato: i due guardano nella stessa direzione, il set è
 * orientato uguale, e montate insieme sembrano parlare al muro. È successo
 * davvero — e si scopre in montaggio, dopo aver pagato le clip.
 */
import { promptInquadratura, promptLuogo, LATI, RIPRESA_PODCAST } from "../lib/studio/podcast-prompt";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

const ospite = promptInquadratura({ ruolo: "ospite", avatarId: 1, nome: "Anna", aspetto: "maglione bianco" }, "studio caldo", "9:16");
const conduce = promptInquadratura({ ruolo: "conduce", avatarId: 2, nome: "Maria", aspetto: "camicia rossa" }, "studio caldo", "9:16");

console.log("\nLE DUE CAMERE SONO OPPOSTE");
prova("l'ospite guarda a sinistra", /towards the LEFT edge/.test(ospite));
prova("il conduttore guarda a destra", /towards the RIGHT edge/.test(conduce));
prova("l'ospite sta sul terzo di destra", /RIGHT third/.test(ospite));
prova("il conduttore sta sul terzo di sinistra", /LEFT third/.test(conduce));
prova("la regola dei 180 gradi e' dichiarata in tutti e due", /180-degree rule/.test(ospite) && /180-degree rule/.test(conduce));

console.log("\nIL SET E' SPECCHIATO SOLO DA UN LATO");
prova("per l'ospite la stanza resta com'e'", /same orientation/.test(ospite) && !/MIRRORED/.test(ospite));
prova("per il conduttore la stanza e' specchiata", /MIRRORED/.test(conduce) && /REVERSE angle/.test(conduce));
prova("la tabella dei lati lo dice in chiaro", LATI.ospite.specchio === false && LATI.conduce.specchio === true);

console.log("\nLA RIPRESA PODCAST: microfono da tavolo in primo piano, persona dietro");
prova("la persona sta DIETRO il microfono, che sta in primo piano", /BEHIND a large studio podcast microphone/.test(ospite) && /FOREGROUND/.test(ospite));
prova("il microfono e' su stelo da tavolo, non a braccio", /desk stand/.test(ospite) && !/boom arm/.test(ospite));
prova("mezzo busto a livello occhi, mani sul tavolo", /chest up at seated eye level/.test(ospite) && /hands resting on the table/.test(ospite));
prova("il set vuoto ha lo stesso tavolo e lo stesso microfono", promptLuogo("", "9:16").includes(RIPRESA_PODCAST.set));
prova("il set vuoto resta senza persone", /No people/.test(promptLuogo("", "9:16")));
prova("una definizione sola: set e inquadratura la condividono", ospite.includes(RIPRESA_PODCAST.persona) && conduce.includes(RIPRESA_PODCAST.persona));

console.log("\nDETERMINISMO: stesso ruolo, stesso prompt");
prova("rigenerare l'ospite da' lo stesso prompt",
  promptInquadratura({ ruolo: "ospite", avatarId: 1, nome: "Anna", aspetto: "maglione bianco" }, "studio caldo", "9:16") === ospite);
prova("i due prompt sono diversi davvero", ospite !== conduce);
prova("il vestiario resta nel prompt", /maglione bianco/.test(ospite) && /camicia rossa/.test(conduce));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
