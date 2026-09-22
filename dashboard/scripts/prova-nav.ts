// Prove di `lib/studio/nav.ts`: la lista canonica della navigazione.
//
// `npx tsx scripts/prova-nav.ts` dalla cartella dashboard.
//
// Quel file è letto da QUATTRO superfici (la sidebar, la barra in alto, il
// rail, il teaser del piano completo), e nessuno dei suoi errori lo vede il
// typecheck: un href duplicato compila, un gruppo rimasto vuoto compila, una
// voce senza `rail` in un gruppo che nel rail esiste compila. Si vedono
// aprendo la pagina — cioè dopo il deploy, e solo se qualcuno passa di lì.

import { NAV_STUDIO, GRUPPI_NAV, ETICHETTA_GRUPPO, voceNavAttiva } from "../lib/studio/nav";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("LA LISTA È UNA SOLA, E NON SI CONTRADDICE");
prova("nessun id ripetuto", new Set(NAV_STUDIO.map((v) => v.id)).size === NAV_STUDIO.length);
prova("nessun href ripetuto: due voci sullo stesso posto sono due nomi per una stanza",
  new Set(NAV_STUDIO.map((v) => v.href)).size === NAV_STUDIO.length);
prova("ogni voce sta in un gruppo dichiarato",
  NAV_STUDIO.every((v) => GRUPPI_NAV.includes(v.gruppo)));
prova("ogni gruppo ha almeno una voce: un titolo su una sezione vuota è un titolo che mente",
  GRUPPI_NAV.every((g) => NAV_STUDIO.some((v) => v.gruppo === g)));
prova("ogni gruppo ha la sua etichetta",
  GRUPPI_NAV.every((g) => (ETICHETTA_GRUPPO[g] ?? "").length > 2));
prova("ogni href sta sotto /studio", NAV_STUDIO.every((v) => v.href.startsWith("/studio")));
prova("ogni voce ha un'icona di UN carattere: il rail mostra solo quella",
  NAV_STUDIO.every((v) => [...v.icona].length === 1));

sezione("NESSUN GRUPPO È UN MURO");
// Il numero non è estetica: sopra le sei voci si smette di leggere la lista e
// si ricomincia a cercare la stessa riga ogni volta — che è il difetto da cui
// questa divisione è nata.
const MAX_PER_GRUPPO = 6;
for (const g of GRUPPI_NAV) {
  const n = NAV_STUDIO.filter((v) => v.gruppo === g).length;
  prova(`«${ETICHETTA_GRUPPO[g]}» ha ${n} voci (max ${MAX_PER_GRUPPO})`, n <= MAX_PER_GRUPPO);
}

sezione("LE VOCI SI SPIEGANO DA SOLE");
{
  // Le uniche che possono stare senza nota sono quelle il cui nome è già la
  // risposta. Tutte le altre — «Doppia», «Native», «Framework» — senza una
  // riga sotto obbligano ad aprirle per sapere cosa sono.
  const senza = NAV_STUDIO.filter((v) => !(v.nota ?? "").trim());
  prova(`ogni voce dice cosa ci fai${senza.length ? `: mancano ${senza.map((v) => v.etichetta).join(", ")}` : ""}`,
    senza.length === 0);
  prova("nessuna nota è più lunga di una riga",
    NAV_STUDIO.every((v) => (v.nota ?? "").length <= 48));
  prova("nessuna nota ripete il nome della voce",
    NAV_STUDIO.every((v) => !(v.nota ?? "").toLowerCase().includes(v.etichetta.toLowerCase())));
}

sezione("IL RAIL È UN SOTTOINSIEME, NON UNA SECONDA LISTA");
{
  const rail = NAV_STUDIO.filter((v) => v.rail);
  prova("il rail esiste e resta corto", rail.length > 0 && rail.length <= 12);
  prova("il rail è più corto della lista: se li contiene tutti non è un rail, è il menu",
    rail.length < NAV_STUDIO.length);
  // Il rail è l'UNICA navigazione dentro allo Studio per il piano completo:
  // un gruppo senza nemmeno una voce nel rail è un gruppo che da lì dentro
  // non esiste.
  for (const g of GRUPPI_NAV) {
    const n = NAV_STUDIO.filter((v) => v.gruppo === g && v.rail).length;
    prova(`«${ETICHETTA_GRUPPO[g]}» arriva nel rail con ${n} voci`, n > 0);
  }
  prova("nel teaser stanno solo materiale e regole: il lavoro si fa entrando nello Studio",
    NAV_STUDIO.filter((v) => v.teaser).every((v) => v.gruppo === "materiale" || v.gruppo === "regole"));
  prova("«Le tue ads» e «Nuova ad» sono sempre nel rail: sono il giro di ogni giorno",
    rail.some((v) => v.id === "ads") && rail.some((v) => v.id === "nuovo"));
}

sezione("QUALE VOCE SI ACCENDE");
{
  const ads = NAV_STUDIO.find((v) => v.id === "ads")!;
  const nuovo = NAV_STUDIO.find((v) => v.id === "nuovo")!;
  prova("«Le tue ads» si accende solo su /studio esatto", voceNavAttiva(ads, "/studio"));
  prova("…e NON dentro un progetto: con il prefisso si accenderebbe ovunque",
    !voceNavAttiva(ads, "/studio/66"));
  prova("«Nuova ad» si accende anche sui percorsi guidati che stanno sotto",
    voceNavAttiva(nuovo, "/studio/nuovo/podcast"));
  prova("una voce non si accende su un percorso che le somiglia soltanto",
    !voceNavAttiva(nuovo, "/studio/nuovodicembre"));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
