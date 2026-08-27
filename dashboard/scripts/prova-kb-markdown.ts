// Prove di `lib/kb-markdown.ts` — l'import Markdown da Notion.
//
// Qui si decide cosa di un documento SPARISCE, e una cosa che sparisce in
// silenzio non la scopre più nessuno. Perciò le prove guardano soprattutto
// due cose: che quello che va tolto sia tolto, e che quello che resta sia
// tutto.

import { daMarkdown, sembraMarkdown } from "../lib/kb-markdown";
import { blocchi } from "../lib/kb-conti";
import { staccaTemplate } from "../lib/kb-importa";

let ok = 0, ko = 0;
const prova = (nome: string, cond: boolean) => {
  if (cond) { ok += 1; console.log("  ✓ " + nome); }
  else { ko += 1; console.log("  ✗ " + nome); }
};

const doc = `# 03-fornitori-e-campioni

Area: Delivery Servizio Affiancamento
Owner: Lorenzo
Versione: 1.0

# (3) FORNITORI E CAMPIONI

Fase A · Step 2

## 1. Obiettivo

<aside>
Portare il cliente dal prodotto scelto ai campioni in mano.

</aside>

![Screenshot.png](cartella/Screenshot.png)

## 5. Step operativi

| Situazione | Quanti campioni |
| --- | --- |
| Non sicuri | 3–4 pezzi |
| Deciso | 20–30 pezzi |

Deadline: [DATA PROSSIMA CALL]

## 10. Prompt

<aside>
**P3.1 · Rispondere a un fornitore**

*Quando:* Ogni volta che il cliente non sa come replicare

*Modello:* Sonnet

*Allega:* Screenshot della conversazione

\`\`\`
Ti condivido lo screenshot di una conversazione.
\`\`\`

**Output atteso:** Un messaggio pronto da incollare.

</aside>
`;

const p = daMarkdown(doc);

console.log("\n— La pulizia —");
prova("il titolo vero è il secondo H1, non lo slug del file",
  p.titolo === "(3) FORNITORI E CAMPIONI");
prova("lo slug del file sparisce dal corpo",
  !p.corpo.includes("03-fornitori-e-campioni"));
prova("le proprietà del database di Notion vengono tolte e contate",
  p.proprieta === 3 && !p.corpo.includes("Owner: Lorenzo"));
prova("i tag <aside> spariscono ma il testo dentro resta",
  !p.corpo.includes("<aside>") && p.corpo.includes("Portare il cliente dal prodotto scelto"));
prova("le immagini si contano, non spariscono zitte",
  p.immagini === 1 && !p.corpo.includes("Screenshot.png"));

// Il caso vero: le cartelle di Notion si chiamano come la pagina, e una
// pagina che si chiama «(0) ONBOARDING» mette una parentesi chiusa dentro
// l'URL. È il caso di TUTTE le procedure, perché hanno il codice tappa nel
// titolo.
prova("un'immagine con una parentesi dentro il percorso viene comunque tolta",
  daMarkdown("# T\n\n![Screenshot.png]((0)%20ONBOARDING/Screenshot.png)\n").immagini === 1);

// La riga che ha fatto nascere il confine sulle proprietà: più giù nel
// documento «Deadline: [DATA]» è contenuto, e va lasciato dov'è.
prova("una riga «Chiave: valore» DOPO la prima sezione non è una proprietà",
  p.corpo.includes("Deadline: [DATA PROSSIMA CALL]"));

console.log("\n— La tabella —");
const bl = blocchi(p.corpo);
const tab = bl.find((b) => b.b === "tabella");
prova("la tabella markdown diventa un blocco tabella",
  !!tab && tab.b === "tabella" && tab.righe.length === 2);
prova("le intestazioni sono quelle giuste",
  !!tab && tab.b === "tabella" && tab.intestazioni.length === 2);
prova("una riga con le barre ma senza separazione resta testo",
  blocchi("| non | una | tabella |").every((b) => b.b !== "tabella"));

console.log("\n— I prompt —");
const t = staccaTemplate(p.corpo);
const p31 = t.find((x) => x.nome.startsWith("P3.1"));
prova("la scheda prompt in grassetto viene riconosciuta", !!p31);
prova("il contorno finisce nei campi suoi, non nel testo da incollare",
  !!p31 && p31.modello === "Sonnet" && p31.quando?.startsWith("Ogni volta") === true
  && p31.allega === "Screenshot della conversazione");
prova("l'output atteso è staccato dal corpo del prompt",
  !!p31 && p31.atteso?.startsWith("Un messaggio pronto") === true
  && !p31.corpo.includes("Output atteso"));

console.log("\n— Il recap dentro un blocco di codice —");
const conRecap = `## 7. Recap

\`\`\`
📋 RECAP — FORNITORI
[NOME CLIENTE] · [DATA]

Ciao [NOME], eccoti il recap.
\`\`\`

## 8. Troubleshooting

Problema: il fornitore non risponde
`;
const rec = staccaTemplate(conRecap).find((x) => x.tipo === "recap");
prova("il recap si stacca anche quando è dentro un blocco di codice", !!rec);
prova("il recap si ferma alla chiusura del blocco, non al titolo dopo",
  !!rec && !rec.corpo.includes("Troubleshooting") && !rec.corpo.includes("```"));

console.log("\n— La scheda del database —");
const conScheda = daMarkdown(`# (8) CREATORS

| Area | Delivery Servizio Affiancamento |
| --- | --- |
| Criticità | Qualità dei contenuti |
| Owner | Lorenzo |
| Priorità | Media |
| Stato | Attiva |

## 1. Obiettivo

Il testo vero.
`).corpo;
prova("la tabella delle proprietà non entra in pagina",
  !conScheda.includes("Delivery Servizio Affiancamento") && conScheda.includes("Il testo vero"));

// Una tabella di CONTENUTO a due colonne resta: è la differenza fra togliere
// l'involucro e mangiarsi il documento.
const conTabella = daMarkdown(`# T

| Situazione | Quanti campioni |
| --- | --- |
| Non sicuri | 3–4 pezzi |
| Deciso | 20–30 pezzi |
| Molto deciso | 50 pezzi |

## 1. Obiettivo

testo
`).corpo;
prova("una tabella di contenuto a due colonne resta dov'è",
  conTabella.includes("Quanti campioni") && conTabella.includes("20–30 pezzi"));
prova("una tabella DOPO la prima sezione non viene mai toccata",
  daMarkdown("# T\n\n## 1. Obiettivo\n\n| Area | x |\n| --- | --- |\n| Owner | y |\n| Stato | z |\n| Priorità | w |\n").corpo.includes("Owner"));

console.log("\n— I toggle di Notion —");
const tog = daMarkdown(`# T

- COME APPROCCIARE IL PERCORSO
    
    Il percorso è ibrido.

- UNA VOCE DI ELENCO IN MAIUSCOLO
- UN'ALTRA VOCE

Testo normale.
`).corpo;
prova("un toggle di primo livello in maiuscolo diventa una sezione",
  tog.includes("## COME APPROCCIARE IL PERCORSO"));
prova("una voce di elenco in maiuscolo SENZA contenuto rientrato resta una voce",
  tog.includes("- UNA VOCE DI ELENCO IN MAIUSCOLO"));
prova("un toggle rientrato non diventa una sezione",
  !daMarkdown("# T\n\n- PADRE\n    - FIGLIO IN MAIUSCOLO\n        testo\n").corpo.includes("## FIGLIO"));
prova("una frase normale non diventa mai una sezione",
  !daMarkdown("# T\n\n- Una cosa da fare\n    dettaglio\n").corpo.includes("##"));

console.log("\n— Il riconoscimento —");
prova("un markdown con titoli si riconosce", sembraMarkdown("# Titolo\n\ntesto"));
prova("un markdown con soli elenchi si riconosce", sembraMarkdown("- una cosa\n- un'altra"));
prova("un testo piatto non è markdown", !sembraMarkdown("solo una frase senza niente"));

console.log(ko === 0 ? `\nTUTTE PASSATE — ${ok} ok, 0 ko` : `\nFALLITE — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
