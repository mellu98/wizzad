/**
 * Le prove del confine fra profili: con quale brand lavora chi è collegato,
 * e dove nasce un file perché nessun altro lo trovi.
 *
 * `npx tsx scripts/prova-brand-conti.ts`. Nessun database.
 */

import { sceltaBrand, NESSUN_BRAND } from "../lib/brand-conti";
import { percorsoNuovo } from "../lib/archivio-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("IL BRAND ATTIVO");
prova("il tuo brand, chiesto, è il tuo", sceltaBrand("mario", ["mario"], "onyx") === "mario");
prova("un brand non tuo ti riporta sul tuo", sceltaBrand("onyx", ["mario"], "onyx") === "mario");
prova("con due brand si sceglie fra i tuoi", sceltaBrand("luigi", ["mario", "luigi"], "onyx") === "luigi");
prova("senza cookie, il primo dei tuoi", sceltaBrand(undefined, ["mario"], "onyx") === "mario");
prova("nessun brand tuo NON ricade su ONYX", sceltaBrand("onyx", [], "onyx") === NESSUN_BRAND);
prova("…nemmeno senza cookie", sceltaBrand(null, [], "onyx") === NESSUN_BRAND);
prova("uno slug storto nell'elenco non conta", sceltaBrand("Mario!", ["Mario!"], "onyx") === NESSUN_BRAND);
prova("un cookie con caratteri strani non passa", sceltaBrand("onyx'; drop", ["mario"], "onyx") === "mario");
prova("il superadmin lavora sul brand che sceglie", sceltaBrand("mario", null, "onyx") === "mario");
prova("…e senza scelta sul predefinito", sceltaBrand(undefined, null, "onyx") === "onyx");

sezione("I NOMI DEI FILE");
const tok = "a".repeat(32);
prova("cartella / brand / nome-token.ext", percorsoNuovo({ cartella: "render", brand: "mario", ext: "mp4", token: tok, nome: "66-12" }) === `render/mario/66-12-${tok}.mp4`);
prova("senza nome basta il token", percorsoNuovo({ cartella: "voce", brand: "mario", ext: "mp3", token: tok }) === `voce/mario/${tok}.mp3`);
prova("un token corto non è un segreto", percorsoNuovo({ cartella: "voce", brand: "mario", ext: "mp3", token: "abc123" }) === null);
prova("un token che non è esadecimale non passa", percorsoNuovo({ cartella: "voce", brand: "mario", ext: "mp3", token: "z".repeat(32) }) === null);
prova("un brand non valido non diventa una cartella", percorsoNuovo({ cartella: "voce", brand: "../onyx", ext: "mp3", token: tok }) === null);
prova("un nome con barre non apre cartelle", !percorsoNuovo({ cartella: "upload", brand: "mario", ext: "png", token: tok, nome: "../../x" })!.slice("upload/mario/".length).includes("/"));
prova("un'estensione strana non passa", percorsoNuovo({ cartella: "upload", brand: "mario", ext: "html?x", token: tok }) === null);
prova("ogni percorso porta il suo brand", percorsoNuovo({ cartella: "upload", brand: "luigi", ext: "png", token: tok })!.startsWith("upload/luigi/"));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
