// In che lingua ESCE una risposta del modello — e come si controlla che
// sia uscita davvero in quella lingua.
//
// Il problema è nato da un fatto misurato: su venti punti del codice che
// chiamano Claude, otto non dicevano in che lingua rispondere. Con un input
// italiano andava bene; con un input in inglese — un'ad di riferimento, una
// trascrizione, una pagina web — il modello rispondeva in inglese, perché è
// quello che un modello fa se nessuno gli dice altro. E il CEO leggeva la
// lettura di un'ad in una lingua che non aveva chiesto.
//
// La regola sta in UN posto — la porta unica `chiamaClaude` — e ogni
// chiamata dichiara una delle tre uscite:
//
//   - `italiano`: tutto ciò che si legge è in italiano. È il default, perché
//     chi gestisce Jarvis legge in italiano; l'input può essere in qualunque
//     lingua;
//   - `{ pubblico: "de" }`: il contenuto per il pubblico (speech, copy,
//     sottotitoli) è nella lingua del progetto; le note per chi gestisce
//     restano in italiano;
//   - `motore`: i campi per un motore di immagini o video sono in inglese —
//     è la lingua che i motori eseguono meglio — e il resto in italiano.
//
// La seconda metà è il controllo: un'istruzione non è una garanzia, e
// «per forza» vuol dire che la risposta si LEGGE prima di consegnarla.
// `rilevaLingua` conta le parole-funzione di ogni lingua (che/non/della…
// contro the/and/of…): non capisce il testo, riconosce la lingua, e su un
// testo lungo lo fa senza sbagliare. Si applica solo all'uscita `italiano`,
// dove il risultato atteso è uno solo: nelle altre due il testo è misto per
// costruzione e un controllo lì darebbe falsi allarmi.
//
// Solo dati e funzioni pure: le prove stanno in `scripts/prova-lingua-uscita.ts`.

import { lingua as linguaDi, LINGUA_DEFAULT } from "@/lib/lingue";

export type Uscita = "italiano" | "motore" | { pubblico: string };

export const USCITA_DEFAULT: Uscita = "italiano";

/** Il blocco che apre il system prompt: viene PRIMA di tutto il resto. */
export function bloccoUscita(u: Uscita): string {
  if (u === "italiano") {
    return [
      "LINGUA DELLA RISPOSTA: ITALIANO, SEMPRE.",
      "Ogni testo libero — analisi, spiegazioni, titoli, motivi, note, descrizioni, valori testuali del JSON — è in italiano.",
      "Vale anche quando il materiale in ingresso (copione, trascrizione, ad di riferimento, pagina web) è in un'altra lingua: si legge nella sua lingua, si risponde in italiano.",
      "Restano nella lingua originale soltanto le citazioni riportate verbatim.",
      "Chiavi JSON, nomi dei campi ed enum tecnici restano quelli richiesti.",
    ].join(" ");
  }
  if (u === "motore") {
    return [
      "LINGUA: i campi destinati a un motore di immagini o video (prompt, regia, descrizioni visive per il modello) sono in INGLESE — è la lingua che i motori eseguono meglio.",
      "Tutto ciò che è rivolto a chi gestisce — motivi, note, spiegazioni, titoli — è in ITALIANO.",
      "Le battute del copione non si traducono e non si riscrivono.",
    ].join(" ");
  }
  const l = linguaDi(u.pubblico);
  return [
    `LINGUA DEL CONTENUTO PER IL PUBBLICO: ${l.nome} (${l.nativo}).`,
    `Speech, copy, testi, sottotitoli — tutto ciò che il pubblico legge o sente — in ${l.nativo}, riscritto per quel mercato e non tradotto.`,
    "Tutto ciò che è rivolto a chi gestisce — note, motivi, spiegazioni, avvisi — è in italiano.",
  ].join(" ");
}

/** La lingua che il controllo si aspetta di leggere; `null` = testo misto, non si controlla. */
export function linguaAttesa(u: Uscita): string | null {
  return u === "italiano" ? LINGUA_DEFAULT : null;
}

// Parole-funzione DISTINTIVE per lingua: corte, frequentissime, e per quanto
// possibile non condivise. «a», «e», «o», «la», «un», «de» stanno fuori
// perché sono di mezza Europa. Le poche condivise («con», «para», «como»)
// contano per entrambe le lingue e la quota le assorbe.
const SEGNALI: Record<string, string[]> = {
  it: ("che non per una della delle del dei degli gli sono anche come più questo questa quando perché essere hanno "
    + "nella nel nello negli nei sul sulla sullo sugli sui dal dalla dallo dagli dai alla allo agli ai con ma già ogni dove cosa tutto senza "
    + "ancora molto dopo prima poi qui così però noi voi loro suo sua suoi sue questi queste quelle quello nostro nostra sempre mentre "
    + "quindi di è ci invece oppure cioè chi qualcosa niente nessuno quale quali mai stato stata dell nell dall sull quest").split(" "),
  en: ("the and of to is that with for are this you your not have from but they what which will can there their about into than "
    + "these those been being would should could when where because while every any some most just only also does did").split(" "),
  pt: ("não uma para com mais você como isso está são também onde porque ainda muito depois antes então aqui nós eles elas seu sua "
    + "seus suas esse essa esses essas isto nosso sempre enquanto os dos das em na nas ao pelo pela é tem já só quem tudo nada ninguém coisa").split(" "),
  fr: ("les des une pour dans est sont pas avec plus vous nous cette ces qui que sur mais aussi comme leur leurs votre notre être avoir "
    + "toujours pendant donc au aux ce cet elle ils elles mes tes ses mon ton très tout toute toutes tous où quoi dont pourquoi parce "
    + "déjà encore jamais rien chose quelque").split(" "),
  es: ("los las una para con más está son también como pero porque aún muy después antes entonces aquí nosotros ellos ellas usted "
    + "esto eso esta estas estos nuestro siempre mientras el sus han hay este ese esa nunca nada nadie algo alguien cuando donde "
    + "quién cómo qué por sin sobre entre hasta desde cada todo toda todos todas otro otra ya así sólo").split(" "),
  de: ("der die das und ist nicht mit für auf sind auch wie mehr wenn aber sie wir ihr dieser diese dieses werden haben kann noch "
    + "schon nur immer während den dem ein eine einen einem einer zu von bei nach über oder dass sich ich kein keine sehr dann hier "
    + "dort wo wer wird wurde seine ihre ihren").split(" "),
  nl: ("het een van niet met voor zijn ook zoals meer als maar wij jullie deze dit die wordt hebben kunnen nog alleen altijd terwijl "
    + "naar door onder bij om uit aan dat dan toch wel geen heeft zou moet veel daar waar wat hoe waarom omdat hij zij jij ons onze "
    + "hun haar").split(" "),
};

const INDICE: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const [lang, parole] of Object.entries(SEGNALI)) {
    for (const p of parole) m.set(p, [...(m.get(p) ?? []), lang]);
  }
  return m;
})();

/** Sotto questi segnali non si giudica: un titolo di tre parole non ha lingua leggibile. */
export const SEGNALI_MINIMI = 12;
/** La lingua vincente deve avere almeno questa quota dei segnali. */
export const QUOTA_MINIMA = 0.6;

export type Rilevata = {
  /** `null` quando il testo è troppo corto o troppo misto per giudicare */
  lingua: string | null;
  /** quota dei segnali della lingua vincente (0-1) */
  quota: number;
  /** quanti segnali in tutto */
  segnali: number;
};

export function rilevaLingua(testo: string): Rilevata {
  const conteggio: Record<string, number> = {};
  let segnali = 0;
  const parole = testo.toLowerCase().match(/[a-zàáâãäåçèéêëìíîïñòóôõöùúûüýÿœæß]+/g) ?? [];
  for (const p of parole) {
    const langs = INDICE.get(p);
    if (!langs) continue;
    segnali++;
    for (const l of langs) conteggio[l] = (conteggio[l] ?? 0) + 1;
  }
  if (segnali < SEGNALI_MINIMI) return { lingua: null, quota: 0, segnali };
  let best: string | null = null;
  let n = 0;
  for (const [l, c] of Object.entries(conteggio)) if (c > n) { best = l; n = c; }
  const quota = n / segnali;
  return quota >= QUOTA_MINIMA ? { lingua: best, quota, segnali } : { lingua: null, quota, segnali };
}

/**
 * Il testo che il modello ha scritto, da leggere per il controllo: i blocchi
 * di testo più i valori testuali dentro gli input dei tool (è lì che sta la
 * risposta quando il tool-use è forzato). Valori corti — un id, un enum —
 * non hanno lingua e restano fuori.
 */
export function testoDaRisposta(content: unknown): string {
  const pezzi: string[] = [];
  const raccogli = (v: unknown, prof: number): void => {
    if (prof > 6) return;
    if (typeof v === "string") {
      if (v.split(/\s+/).length >= 4) pezzi.push(v);
    } else if (Array.isArray(v)) {
      for (const x of v) raccogli(x, prof + 1);
    } else if (v && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) raccogli(x, prof + 1);
    }
  };
  if (!Array.isArray(content)) return "";
  for (const b of content as { type?: string; text?: string; input?: unknown }[]) {
    if (b?.type === "text" && typeof b.text === "string") pezzi.push(b.text);
    else if (b?.type === "tool_use") raccogli(b.input, 0);
  }
  return pezzi.join("\n");
}

/** La risposta è nella lingua sbagliata? Solo quando è certo: lunga e netta. */
export function linguaSbagliata(u: Uscita, content: unknown): { sbagliata: boolean; rilevata: string | null } {
  const attesa = linguaAttesa(u);
  if (!attesa) return { sbagliata: false, rilevata: null };
  const r = rilevaLingua(testoDaRisposta(content));
  if (!r.lingua) return { sbagliata: false, rilevata: null };
  return { sbagliata: r.lingua !== attesa, rilevata: r.lingua };
}

/** L'insistenza per il secondo tentativo, quando il primo è uscito nella lingua sbagliata. */
export function insistenzaLingua(rilevata: string): string {
  const l = linguaDi(rilevata);
  return `ATTENZIONE: la risposta precedente era in ${l.nome.toLowerCase()}. È SBAGLIATO. Riscrivi tutto in ITALIANO — anche se il materiale in ingresso è in ${l.nome.toLowerCase()}.`;
}
