import "server-only";
import { callTool } from "@/lib/agents";
import { chiaveClaude, contestoMarca } from "./statiche";
import { STILI_AD } from "./styles";

// «Metti solo il copy»: chi decide tutto il resto, e con quali limiti.
//
// L'automatico non è una scorciatoia sul controllo: è una scorciatoia sulle
// DOMANDE. I percorsi guidati chiedono dieci cose perché ognuna cambia l'ad;
// qui le stesse dieci decisioni le prende il modello — e le DICHIARA, una per
// una, con il motivo accanto. Una scelta automatica che non si vede è una
// scelta che non puoi correggere, ed è quello che rende inutilizzabile un
// «fai tutto tu».
//
// Tre regole ferme:
//
//   1. **si sceglie solo fra ciò che esiste.** Gli avatar arrivano dal roster
//      del brand e gli stili dal catalogo: un volto inventato è un'ad senza
//      volto, e uno stile inventato è il default del modello;
//   2. **il copy non si tocca.** Vale qui la stessa regola di tutto lo
//      Studio: le parole sono del CEO, il sistema ne è il lettore;
//   3. **il podcast resta guidato.** Richiede un set generato vuoto e due
//      inquadrature bloccate PRIMA del copione — tre immagini e un ordine che
//      non si può indovinare dal testo. Dirlo è meglio che produrre
//      un'intervista in cui le due camere non sono mai state fissate.

export type Framework = "voiceover_broll" | "voiceover_racconto" | "autority";

export type Scelte = {
  framework: Framework;
  /** l'id di un avatar del brand, o null quando il formato non ne ha bisogno */
  avatar_id: number | null;
  stile: string;
  formato: "9:16" | "1:1" | "16:9";
  luogo: string | null;
  nome: string;
  /**
   * Il mondo visivo degli inserti nel ramo autority — dal catalogo di
   * `lib/studio/stili-broll.ts`. Il modello non lo sceglie: non è nel tool
   * schema qui sotto, perché è una decisione estetica che si fa GUARDANDO
   * le opzioni, come nel percorso guidato. Arriva dal client solo quando il
   * framework è «autority» e la persona l'ha scelto nella pagina.
   */
  stile_broll?: string | null;
  /** perché ha scelto così, campo per campo: è ciò che rende correggibile la scelta */
  perche: { framework?: string; avatar?: string; stile?: string; formato?: string };
};

const MODELLO = "claude-sonnet-5";

export async function scegliImpostazioni(opts: {
  brand: string;
  copy: string;
  avatars: { id: number; name: string; description: string | null; conFoto: boolean }[];
}): Promise<{ ok: true; scelte: Scelte; avvisi: string[] } | { ok: false; error: string }> {
  const testo = opts.copy.trim();
  if (!testo) return { ok: false, error: "Incolla il copy: senza parole non c'è niente da leggere." };

  const usabili = opts.avatars.filter((a) => a.conFoto);
  const k = await chiaveClaude();
  if (!k.ok) return { ok: false, error: k.error };

  const contesto = await contestoMarca(opts.brand);
  const r = await callTool({
    apiKey: k.apiKey, model: MODELLO, maxTokens: 1200,
    fonte: "autopilota-scelte", brand: opts.brand,
    system: [
      "Scegli come girare un'ad partendo dal suo copy, fra formati che esistono già.",
      "Non riscrivere il copy e non giudicarlo: decidi soltanto COME va girato.",
      "Puoi scegliere solo fra gli avatar elencati e fra gli stili elencati: inventarne uno produce un'ad senza volto o senza estetica.",
      "Per ogni scelta dai un motivo di una riga, concreto, che si possa contraddire.",
      usabili.length === 0
        ? "ATTENZIONE: non c'è nessun avatar con foto. Scegli un formato che non richiede un volto."
        : "",
    ].filter(Boolean).join(" "),
    userMsg: [
      contesto ? `Contesto del brand:\n${contesto.slice(0, 3000)}` : "",
      usabili.length
        ? `Avatar disponibili (id · nome · descrizione):\n${usabili.map((a) => `${a.id} · ${a.name} · ${a.description ?? "—"}`).join("\n")}`
        : "Nessun avatar con foto di riferimento.",
      `Stili disponibili:\n${STILI_AD.map((s) => `${s.id} · ${s.nome} — ${s.quando}`).join("\n")}`,
      `Copy dell'ad:\n${testo.slice(0, 8000)}`,
    ].filter(Boolean).join("\n\n"),
    tool: {
      name: "scelte",
      description: "Come girare questa ad.",
      input_schema: {
        type: "object",
        properties: {
          framework: {
            type: "string",
            enum: ["voiceover_broll", "voiceover_racconto", "autority"],
            description: [
              "voiceover_broll: una voce racconta e si vede solo ciò di cui parla, nessuna persona in campo — quando la prova sta nella cosa.",
              "voiceover_racconto: una voce racconta e si vede il protagonista a cui è successo, che però non parla in camera.",
              "autority: una persona credibile parla in camera per tutta la durata e ogni cosa dimostrabile diventa un inserto — quando bisogna DIMOSTRARE.",
            ].join(" "),
          },
          avatar_id: { type: "integer", description: "l'id di un avatar dell'elenco; ometti se il formato non mostra nessuno" },
          stile: { type: "string", description: "l'id di uno stile dell'elenco" },
          formato: { type: "string", enum: ["9:16", "1:1", "16:9"] },
          luogo: { type: "string", description: "dove siamo, in una riga, se il copy lo suggerisce" },
          nome: { type: "string", description: "un nome breve per l'ad, in italiano" },
          perche_framework: { type: "string" },
          perche_avatar: { type: "string" },
          perche_stile: { type: "string" },
          perche_formato: { type: "string" },
        },
        required: ["framework", "stile", "formato", "nome", "perche_framework"],
      },
    },
  });
  if (!r.ok) return { ok: false, error: r.error ?? "la lettura non è riuscita" };

  const i = (r.input ?? {}) as Record<string, unknown>;
  const avvisi: string[] = [];

  // Ogni scelta si valida contro ciò che esiste davvero. Un id inventato non
  // fallisce a runtime: fallisce in silenzio, generando l'ad di nessuno.
  const framework = (["voiceover_broll", "voiceover_racconto", "autority"] as const)
    .includes(i.framework as Framework) ? (i.framework as Framework) : "voiceover_broll";

  let avatarId = Number(i.avatar_id) || null;
  if (avatarId && !usabili.some((a) => a.id === avatarId)) {
    avvisi.push("L'avatar scelto non esiste fra quelli con foto: l'ho tolto.");
    avatarId = null;
  }
  // I formati che mostrano una persona senza averne una non si possono girare:
  // meglio scendere al b-roll e dirlo che consegnare un'ad senza volto.
  if (!avatarId && framework !== "voiceover_broll") {
    if (usabili.length === 0) {
      return {
        ok: false,
        error: "Per questo copy servirebbe un volto, e non c'è nessun avatar con foto di riferimento. Creane uno dalla libreria Avatar, oppure usa il percorso «voce fuori campo — b-roll», che non mostra nessuno.",
      };
    }
    avatarId = usabili[0].id;
    avvisi.push(`Nessun avatar scelto per un formato che ne ha bisogno: ho preso ${usabili[0].name}. Cambialo se non è lui.`);
  }

  const stile = STILI_AD.some((s) => s.id === i.stile) ? String(i.stile) : STILI_AD[0].id;
  if (stile !== i.stile) avvisi.push("Lo stile proposto non è in catalogo: ho usato il primo.");

  const formato = (["9:16", "1:1", "16:9"] as const).includes(i.formato as "9:16")
    ? (i.formato as "9:16" | "1:1" | "16:9") : "9:16";

  return {
    ok: true,
    avvisi,
    scelte: {
      framework, avatar_id: avatarId, stile, formato,
      luogo: (i.luogo as string)?.trim() || null,
      nome: (i.nome as string)?.trim() || "Ad senza nome",
      perche: {
        framework: (i.perche_framework as string) ?? undefined,
        avatar: (i.perche_avatar as string) ?? undefined,
        stile: (i.perche_stile as string) ?? undefined,
        formato: (i.perche_formato as string) ?? undefined,
      },
    },
  };
}
