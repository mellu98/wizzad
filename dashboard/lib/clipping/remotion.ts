import "server-only";

// Il montaggio delle clip, con la stessa regola dello Studio: Jarvis prepara
// il PROGETTO, il render lo fa la macchina che ce l'ha già. Su una funzione
// serverless un export di dieci clip vorrebbe dire tenere occupato un
// container per dieci minuti, per fare gratis quello che il tuo computer fa
// gratis.
//
// Qui però c'è una differenza importante rispetto allo Studio: i sottotitoli
// NON sono stimati. Vengono da Scribe, che dice quando ogni parola viene
// pronunciata — quindi il karaoke (la parola che si accende mentre la senti)
// è preciso al fotogramma invece che «giusto nella proporzione».
//
// Il pacchetto contiene UNA composizione per clip: si renderizza quella che
// serve, non tutte, e ognuna esce col suo nome.

import { righeDaParole, paroleNellaFinestra, type ParolaTempo } from "./sottotitoli";
import { templateById } from "./template";
import { montaggioDa, stileSottotitoloById } from "./stili-sottotitoli";

const FPS = 30;

export type MomentoExport = {
  id: number;
  idx: number;
  da: number;
  a: number;
  titolo: string | null;
  template: string | null;
  /** la configurazione dell'editor: stile, modo, titolo, marchio */
  editor?: unknown;
};

export type PacchettoClip = {
  files: Record<string, string>;
  clip: number;
  durataTotale: number;
  avvisi: string[];
};

const nomeFile = (s: string, i: number) =>
  (s || `clip-${i}`).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || `clip-${i}`;

export function costruisciPacchettoClip(opts: {
  nome: string;
  sorgente: string;
  parole: ParolaTempo[];
  momenti: MomentoExport[];
}): PacchettoClip {
  const avvisi: string[] = [];
  const momenti = [...opts.momenti].sort((a, b) => a.idx - b.idx);
  if (momenti.length === 0) avvisi.push("Nessuna clip approvata: il pacchetto sarebbe vuoto.");
  if (!/^https?:\/\//.test(opts.sorgente)) avvisi.push("La sorgente non è un URL raggiungibile: il render non troverebbe il video.");

  const clip = momenti.map((m, i) => {
    const durata = Math.max(1, m.a - m.da);
    const dentro = paroleNellaFinestra(opts.parole, m.da, m.a);
    if (dentro.length === 0) avvisi.push(`Clip ${m.idx}: nessuna parola nella finestra — uscirà senza sottotitoli.`);
    const t = templateById(m.template);
    // Il montaggio deciso nell'editor: è lo STESSO oggetto che disegna
    // l'anteprima. Se il render leggesse altro, l'anteprima mentirebbe — ed
    // è il difetto che rende inutile un editor.
    const mo = montaggioDa(m.editor);
    const st = stileSottotitoloById(mo.stile);
    return {
      id: m.id,
      nome: nomeFile(m.titolo ?? "", i + 1),
      titolo: m.titolo ?? "",
      // I frame della SORGENTE da cui parte e a cui finisce: Remotion taglia
      // con startFrom, non serve pre-tagliare il file.
      inizioFrame: Math.round(m.da * FPS),
      durataFrame: Math.round(durata * FPS),
      durataSecondi: Math.round(durata * 10) / 10,
      template: { id: t.id, parlato: t.parlato, sotto: t.sotto },
      montaggio: {
        y: mo.y, dimensione: mo.dimensione,
        titolo: mo.titolo || (m.titolo ?? ""),
        titoloFrame: Math.round(mo.titoloSecondi * FPS), titoloY: mo.titoloY,
        marchio: mo.marchio, marchioPos: mo.marchioPos,
        stile: {
          colore: st.colore, evidenza: st.evidenza, modoEvidenza: st.modoEvidenza,
          maiuscolo: st.maiuscolo, peso: st.peso, contorno: st.contorno,
          ombra: st.ombra, sfondo: st.sfondo, spaziatura: st.spaziatura,
        },
      },
      // Le righe sono già rebasate sull'inizio della clip: qui diventano frame.
      righe: righeDaParole(dentro, { perRiga: mo.modo === "parola" ? 1 : mo.perRiga }).map((r) => ({
        da: Math.max(0, Math.round(r.da * FPS)),
        durata: Math.max(4, Math.round((r.a - r.da) * FPS)),
        testo: r.testo,
        parole: r.parole.map((p) => ({
          testo: p.testo,
          da: Math.max(0, Math.round(p.da * FPS)),
          a: Math.max(1, Math.round(p.a * FPS)),
        })),
      })),
    };
  });

  const props = {
    titolo: opts.nome,
    sorgente: opts.sorgente,
    fps: FPS,
    width: 1080,
    height: 1920,
    clip,
  };

  const files: Record<string, string> = {
    "props.json": JSON.stringify(props, null, 2),

    "package.json": JSON.stringify({
      name: nomeFile(opts.nome, 0) || "clip",
      version: "1.0.0",
      private: true,
      scripts: {
        assets: "node scarica-assets.mjs",
        studio: "remotion studio src/index.ts",
        render: "node render-tutte.mjs",
      },
      dependencies: { "@remotion/cli": "^4.0.0", remotion: "^4.0.0", react: "^18.3.1", "react-dom": "^18.3.1" },
    }, null, 2),

    "src/index.ts":
      `import { registerRoot } from "remotion";\nimport { Root } from "./Root";\n\nregisterRoot(Root);\n`,

    "src/Root.tsx":
      `import { Composition } from "remotion";\nimport props from "../props.json";\nimport { Clip } from "./Clip";\n\n` +
      `// Una composizione per clip: si renderizza quella che serve, non tutte.\n` +
      `export const Root: React.FC = () => (\n  <>\n    {props.clip.map((c) => (\n` +
      `      <Composition\n        key={c.id}\n        id={c.nome}\n        component={Clip as never}\n` +
      `        durationInFrames={c.durataFrame}\n        fps={props.fps}\n        width={props.width}\n        height={props.height}\n` +
      `        defaultProps={{ clip: c, sorgente: props.sorgente } as never}\n      />\n    ))}\n  </>\n);\n`,

    "src/Clip.tsx":
      `import { AbsoluteFill, OffthreadVideo, useCurrentFrame } from "remotion";\n\n` +
      `// Il karaoke: la riga sta a schermo e la parola che stai sentendo si\n` +
      `// accende. I tempi vengono dalla trascrizione, non da una stima: se una\n` +
      `// parola si accende in anticipo e' la trascrizione da correggere in\n` +
      `// props.json, non una costante da spostare qui.\n` +
      `//\n` +
      `// Lo stile arriva dai dati (l'editor lo ha scelto), non da costanti in\n` +
      `// questo file: cosi' l'anteprima nell'app e il render sono la stessa cosa.\n` +
      `type Parola = { testo: string; da: number; a: number };\n` +
      `type Riga = { da: number; durata: number; testo: string; parole: Parola[] };\n` +
      `type Stile = {\n  colore: string; evidenza: string; modoEvidenza: "colore" | "barra";\n` +
      `  maiuscolo: boolean; peso: number; contorno: number; ombra: string | null;\n  sfondo: string | null; spaziatura: number;\n};\n` +
      `type Montaggio = {\n  y: number; dimensione: number; titolo: string; titoloFrame: number; titoloY: number;\n` +
      `  marchio: string; marchioPos: string; stile: Stile;\n};\n` +
      `type ClipProps = {\n  clip: {\n    nome: string; inizioFrame: number; durataFrame: number;\n` +
      `    template: { id: string; parlato: number; sotto: number };\n    montaggio: Montaggio;\n    righe: Riga[];\n  };\n  sorgente: string;\n};\n\n` +
      `const contorno = (px: number) =>\n` +
      `  px ? [\`\${px}px \${px}px 0 #000\`, \`-\${px}px \${px}px 0 #000\`, \`\${px}px -\${px}px 0 #000\`, \`-\${px}px -\${px}px 0 #000\`].join(", ") : "";\n\n` +
      `export const Clip: React.FC<ClipProps> = ({ clip, sorgente }) => {\n` +
      `  const frame = useCurrentFrame();\n` +
      `  const { montaggio: m, template } = clip;\n` +
      `  const s = m.stile;\n` +
      `  const riga = clip.righe.find((r) => frame >= r.da && frame < r.da + r.durata);\n` +
      `  const altezza = template.sotto > 0 ? template.parlato + "%" : "100%";\n` +
      `  const alto = m.marchioPos.startsWith("alto");\n` +
      `  const sinistra = m.marchioPos.endsWith("sx");\n\n` +
      `  return (\n    <AbsoluteFill style={{ backgroundColor: "#000", fontFamily: "Inter, system-ui, sans-serif" }}>\n` +
      `      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: altezza, overflow: "hidden" }}>\n` +
      `        <OffthreadVideo src={sorgente} startFrom={clip.inizioFrame}\n` +
      `          style={{ width: "100%", height: "100%", objectFit: "cover" }} />\n      </div>\n\n` +
      `      {m.titolo && (m.titoloFrame === 0 || frame < m.titoloFrame) ? (\n` +
      `        <div style={{ position: "absolute", top: m.titoloY + "%", left: "6%", right: "6%", textAlign: "center",\n` +
      `          fontWeight: 800, fontSize: 62, lineHeight: 1.1, color: "#fff",\n` +
      `          textShadow: "0 4px 18px rgba(0,0,0,.55)" }}>{m.titolo}</div>\n      ) : null}\n\n` +
      `      {riga ? (\n        <div style={{ position: "absolute", top: m.y + "%", left: "6%", right: "6%", textAlign: "center" }}>\n` +
      `          <span style={{ display: "inline-block", padding: s.sfondo ? "0.12em 0.4em" : 0,\n` +
      `            background: s.sfondo ?? undefined, borderRadius: s.sfondo ? 12 : 0,\n` +
      `            color: s.colore, fontWeight: s.peso, fontSize: m.dimensione + "vw",\n` +
      `            letterSpacing: s.spaziatura + "em", lineHeight: 1.18,\n` +
      `            textTransform: s.maiuscolo ? "uppercase" : "none",\n` +
      `            textShadow: [contorno(s.contorno), s.ombra ?? ""].filter(Boolean).join(", ") || undefined }}>\n` +
      `            {riga.parole.map((p, i) => {\n` +
      `              const acceso = frame >= p.da && frame < p.a;\n` +
      `              const evid = acceso\n` +
      `                ? (s.modoEvidenza === "barra"\n` +
      `                    ? { background: s.evidenza, color: "#0b0b10", padding: "0 0.16em", borderRadius: "0.08em" }\n` +
      `                    : { color: s.evidenza })\n                : {};\n` +
      `              return (\n                <span key={i} style={evid}>\n                  {p.testo}{i < riga.parole.length - 1 ? " " : ""}\n                </span>\n              );\n            })}\n` +
      `          </span>\n        </div>\n      ) : null}\n\n` +
      `      {m.marchio ? (\n        <div style={{ position: "absolute", [alto ? "top" : "bottom"]: "4%",\n` +
      `          [sinistra ? "left" : "right"]: "5%", color: "rgba(255,255,255,.85)",\n` +
      `          fontSize: 28, fontWeight: 700, textShadow: "0 2px 10px rgba(0,0,0,.6)" }}>{m.marchio}</div>\n      ) : null}\n` +
      `    </AbsoluteFill>\n  );\n};\n`,

    "scarica-assets.mjs":
      `import { createWriteStream } from "node:fs";\nimport { mkdir } from "node:fs/promises";\nimport { readFile, writeFile } from "node:fs/promises";\nimport { Readable } from "node:stream";\nimport { pipeline } from "node:stream/promises";\n\n` +
      `// Gli URL dei provider e dello storage scadono. Renderizzare con una\n` +
      `// sorgente scaduta non dà errore: dà un video nero. Questo script porta\n` +
      `// il file in locale e riscrive props.json.\n` +
      `const props = JSON.parse(await readFile("props.json", "utf8"));\n` +
      `await mkdir("public", { recursive: true });\n` +
      `const url = props.sorgente;\n` +
      `if (!/^https?:/.test(url)) { console.log("Sorgente già locale, niente da fare."); process.exit(0); }\n` +
      `const est = (url.split("?")[0].match(/\\.(mp4|mov|webm|m4v)$/i) ?? [".mp4"])[0];\n` +
      `const dest = \`public/sorgente\${est}\`;\n` +
      `console.log("Scarico la sorgente…");\n` +
      `const r = await fetch(url);\nif (!r.ok) { console.error("Download fallito:", r.status); process.exit(1); }\n` +
      `await pipeline(Readable.fromWeb(r.body), createWriteStream(dest));\n` +
      `props.sorgente = dest.replace("public/", "");\n` +
      `await writeFile("props.json", JSON.stringify(props, null, 2));\n` +
      `console.log("Fatto:", dest);\n`,

    "render-tutte.mjs":
      `import { execSync } from "node:child_process";\nimport { readFile, mkdir } from "node:fs/promises";\n\n` +
      `const props = JSON.parse(await readFile("props.json", "utf8"));\n` +
      `await mkdir("out", { recursive: true });\n` +
      `for (const c of props.clip) {\n` +
      `  console.log("→", c.nome, \`(\${c.durataSecondi}s)\`);\n` +
      `  execSync(\`npx remotion render src/index.ts \${c.nome} out/\${c.nome}.mp4\`, { stdio: "inherit" });\n}\n`,

    "CLAUDE.md":
      `# Pacchetto clip — ${opts.nome}\n\n` +
      `Il montaggio delle clip verticali. wizzadd.ai ha preparato il progetto, il render lo fa questa macchina.\n\n` +
      `## Come si usa\n\n` +
      "```bash\nnpm install\nnpm run assets   # scarica la sorgente in locale: gli URL scadono\nnpm run studio   # anteprima interattiva\nnpm run render   # renderizza tutte le clip in out/\n```\n\n" +
      `## Cosa c'è dentro\n\n` +
      `- \`props.json\` — **il dato**: sorgente, clip, tagli in frame e sottotitoli parola per parola.\n` +
      `- \`src/Clip.tsx\` — **la forma**: come appare una clip. Si estende qui.\n` +
      `- una composizione per clip, col nome della clip: si renderizza singolarmente con\n` +
      `  \`npx remotion render src/index.ts <nome> out/<nome>.mp4\`.\n\n` +
      `## Le regole\n\n` +
      `1. **props è il dato, \`Clip.tsx\` è la forma.** Per cambiare cosa si vede si tocca il componente; per cambiare cosa dice, props.\n` +
      `2. **I tempi dei sottotitoli sono misurati**, non stimati: vengono dalla trascrizione parola per parola. Una parola che si accende storta è un errore di trascrizione, e si corregge in props.json.\n` +
      `3. **La sorgente va scaricata prima** (\`npm run assets\`): renderizzare da un URL scaduto produce un video nero senza segnalare errori.\n`,
  };

  return {
    files,
    clip: clip.length,
    durataTotale: Math.round(clip.reduce((t, c) => t + c.durataSecondi, 0)),
    avvisi,
  };
}
