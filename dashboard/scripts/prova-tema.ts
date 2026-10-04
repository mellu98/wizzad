/**
 * Le prove del tema: chiaro di default, scuro solo se scelto.
 *
 * `npx tsx scripts/prova-tema.ts`. Nessun database.
 */

import { readFileSync } from "node:fs";
import { temaDa, altroTema, cookieTema, COOKIE_TEMA } from "../lib/tema";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

sezione("IL TEMA");
prova("senza cookie è chiaro", temaDa(undefined) === "chiaro" && temaDa(null) === "chiaro");
prova("«scuro» è scuro", temaDa("scuro") === "scuro");
prova("un valore strano non rompe niente: chiaro", temaDa("<script>") === "chiaro" && temaDa("dark") === "chiaro");
prova("il bottone propone l'altro", altroTema("chiaro") === "scuro" && altroTema("scuro") === "chiaro");
prova("il cookie vale per tutto il sito", cookieTema("scuro").startsWith(`${COOKIE_TEMA}=scuro;`) && cookieTema("scuro").includes("path=/"));

// Il foglio di stile: un tema è un blocco di variabili. Se il chiaro non
// ridefinisce un token che lo scuro usa, quel colore resta scuro sul fondo
// chiaro — ed è esattamente il difetto che si vede solo aprendo la pagina.
sezione("LE VARIABILI DEI DUE TEMI");
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const blocco = (sel: string) => {
  const i = css.indexOf(sel);
  if (i < 0) return "";
  return css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
};
const nomi = (b: string) => new Set([...b.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
const scuro = nomi(blocco(":root {"));
const chiaro = nomi(blocco('html[data-tema="chiaro"] {'));
const colori = [...scuro].filter((n) => !/radius|respiro/.test(n));
const mancanti = colori.filter((n) => !chiaro.has(n));
prova(`il chiaro ridefinisce ogni colore dello scuro${mancanti.length ? ` (mancano: ${mancanti.join(", ")})` : ""}`, chiaro.size > 0 && mancanti.length === 0);
prova("il chiaro dichiara color-scheme: i campi nativi (select, date, scrollbar) seguono il tema", /html\[data-tema="chiaro"\]\s*\{[^}]*color-scheme:\s*light/.test(css));
// Il bianco come velo o bordo (rgba(255,255,255,…)) sul fondo chiaro sparisce:
// passa da --velo-rgb, che nello scuro vale ancora bianco.
const bianchi = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter((m) => !/\.lp2|\.sn2/.test(m[1]))
  .flatMap((m) => m[2].split(";").filter((d) => /^\s*(background|border|box-shadow|outline)/.test(d) && /rgba?\(\s*255\s*,\s*255\s*,\s*255/.test(d)));
prova(`nessun velo bianco scritto a mano fuori dalla vetrina${bianchi.length ? ` (${bianchi.length}: ${bianchi.slice(0, 3).join(" | ").trim()})` : ""}`, bianchi.length === 0);

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
