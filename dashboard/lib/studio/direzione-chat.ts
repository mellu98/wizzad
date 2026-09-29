import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { deduciMani } from "@/lib/studio/mani";
import { STILI_BROLL } from "@/lib/studio/stili-broll";

// La chat della Direzione: cambia l'assetto di UN'AD, e niente altro.
//
// Non è l'assistente generale dello Studio (`/studio/assistente`), che ha in
// mano tutti i tool del server MCP e può creare progetti, generare, leggere i
// numeri. Qui il perimetro è una cosa sola — questo progetto — e la ragione è
// che il perimetro È la sicurezza: gli id delle scene, dei volti e dei luoghi
// vengono risolti dentro il progetto, quindi il modello non può toccare un'ad
// che non stai guardando, e non può inventare un id (un id inventato non
// fallisce: assegna il volto di nessuno).
//
// Due confini che non si spostano:
//
//   1. **la chat non spende.** Cambia chi recita, dove, cosa si vede e cosa
//      si dice — tutto testo. Le generazioni restano i bottoni che hai sotto
//      gli occhi, col prezzo scritto sopra: un'AI che decide da sola di
//      pagare venti clip è il modo più rapido di svuotare un conto;
//   2. **ogni scrittura si rilegge.** Il risultato che torna al modello è
//      quello che c'è nel database dopo la scrittura, non quello che era
//      stato chiesto — è la stessa regola dell'executor di Hermes.

export type Strumento = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

const num = (d: string) => ({ type: "number", description: d });
const str = (d: string) => ({ type: "string", description: d });
const scene = () => ({
  type: "array", items: { type: "number" },
  description: "I numeri di scena (quelli che si vedono nello Storyboard). Vuoto o assente = tutte le battute dell'ad.",
});

export const STRUMENTI: Strumento[] = [
  {
    name: "assegna_volto",
    description: "Mette un volto (avatar) su una o più scene. Il nome deve essere uno degli avatar elencati nello stato; per togliere il volto usa avatar vuoto. Su un inserto b-roll il volto va messo solo se la persona deve comparire davvero.",
    inputSchema: { type: "object", properties: { scene: scene(), avatar: str("Nome dell'avatar, o vuoto per «nessuno»") }, required: [] },
  },
  {
    name: "crea_avatar",
    description: "Crea un personaggio nuovo per il brand (nome, com'è fatto, come è vestito) e lo rende assegnabile. NON genera il ritratto: senza almeno una foto di riferimento il volto cambia a ogni clip, e il ritratto si genera dal pannello avatar perché si paga.",
    inputSchema: {
      type: "object",
      properties: {
        nome: str("Come si chiama, es. «Anna»"),
        descrizione: str("Chi è: età, corporatura, capelli, tratti. In italiano."),
        vestiario: str("Come è vestito, se conta"),
        assegna_a: scene(),
      },
      required: ["nome", "descrizione"],
    },
  },
  {
    name: "imposta_luogo",
    description: "Mette il luogo (una stanza già salvata nel brand) su una o più scene. Vuoto = nessun luogo.",
    inputSchema: { type: "object", properties: { scene: scene(), luogo: str("Nome del luogo fra quelli elencati, o vuoto") }, required: [] },
  },
  {
    name: "imposta_ambiente",
    description: "Mette l'ambiente (vestiti, luce, inquadratura salvati insieme) su una o più scene. Vuoto = come la serie.",
    inputSchema: { type: "object", properties: { scene: scene(), ambiente: str("Nome dell'ambiente fra quelli elencati, o vuoto") }, required: [] },
  },
  {
    name: "imposta_serie",
    description: "Le impostazioni che valgono per TUTTA l'ad: il volto predefinito, il luogo e l'ambiente della serie, e il mondo visivo degli inserti. È il posto giusto quando la stessa cosa vale per ogni scena, invece di ripeterla scena per scena.",
    inputSchema: {
      type: "object",
      properties: {
        avatar: str("Volto predefinito dell'ad, o vuoto per toglierlo"),
        ambiente: str("Ambiente della serie, o vuoto"),
        stile_inserti: str(`Mondo visivo degli inserti: ${STILI_BROLL.map((s) => s.id).join(", ")}, o vuoto per «come il resto dell'ad»`),
      },
      required: [],
    },
  },
  {
    name: "aggiungi_inserto",
    description: "Appende un b-roll a una battuta: una clip muta e separata che mostra la cosa di cui si parla. Serve dove c'è qualcosa da FAR VEDERE (un oggetto, un numero, un gesto, un prima/dopo); su una battuta emotiva toglie la faccia di chi parla, che è quello che vende. Mai due inserti di fila.",
    inputSchema: {
      type: "object",
      properties: {
        scena: num("Il numero della battuta a cui appendere l'inserto"),
        cosa: str("Cosa si vede nell'inserto, IN INGLESE: è la regia con cui viene girato"),
        secondi: num("Durata, 3-6 secondi"),
      },
      required: ["scena", "cosa"],
    },
  },
  {
    name: "scrivi_regia",
    description: "Riscrive «cosa si vede» di una scena: inquadratura, ambiente, azione, luce. IN INGLESE, perché la esegue un motore video. Non tocca la battuta.",
    inputSchema: { type: "object", properties: { scena: num("Numero della scena"), regia: str("La regia, in inglese") }, required: ["scena", "regia"] },
  },
  {
    name: "riscrivi_battuta",
    description: "Riscrive quello che la persona DICE in una scena. Da usare soltanto quando ti viene chiesto esplicitamente di cambiare il copy: il testo è del CEO, e riscriverlo di iniziativa cambia l'ad senza che nessuno l'abbia deciso.",
    inputSchema: { type: "object", properties: { scena: num("Numero della scena"), testo: str("La battuta nuova, nella lingua dell'ad") }, required: ["scena", "testo"] },
  },
  {
    name: "imposta_mani",
    description: "Dichiara cosa fanno le mani: «prodotto» (lo tiene e lo mostra, e le foto vere del prodotto entrano come riferimenti) o «libere» (gesticola, nessun oggetto in mano).",
    inputSchema: {
      type: "object",
      properties: { scene: scene(), mani: { type: "string", enum: ["prodotto", "libere"], description: "prodotto | libere" } },
      required: ["mani"],
    },
  },
];

type Riga = {
  id: number; idx: number; beat: string | null; speech: string | null; prompt: string | null;
  duration_s: number; shot: string | null; avatar_id: number | null; luogo_id: number | null;
  ambiente_id: number | null; audio_mode: string | null; parent_scene_id: number | null;
};
type Anagrafe = { id: number; name: string }[];

export type Stato = {
  progetto: { id: number; name: string; avatar_id: number | null; ambiente_id: number | null; stile_broll: string | null; lingua: string | null };
  scene: Riga[];
  avatars: { id: number; name: string; conFoto: boolean }[];
  luoghi: Anagrafe;
  ambienti: Anagrafe;
};

/** Tutto quello che serve per ragionare su quest'ad, letto una volta sola. */
export async function leggiStato(progettoId: number, brand: string): Promise<Stato | null> {
  const sb = getServerSupabase();
  const [p, s, a, l, am] = await Promise.all([
    sb.from("studio_projects").select("id, name, avatar_id, ambiente_id, stile_broll, lingua").eq("id", progettoId).eq("brand", brand).maybeSingle(),
    sb.from("studio_scenes")
      .select("id, idx, beat, speech, prompt, duration_s, shot, avatar_id, luogo_id, ambiente_id, audio_mode, parent_scene_id")
      .eq("project_id", progettoId).eq("brand", brand).order("idx"),
    sb.from("studio_avatars").select("id, name, reference_urls").eq("brand", brand).order("id"),
    sb.from("studio_luoghi").select("id, name").eq("brand", brand).order("id"),
    sb.from("studio_ambienti").select("id, name").eq("brand", brand).order("id"),
  ]);
  if (!p.data) return null;
  return {
    progetto: p.data as Stato["progetto"],
    scene: ((s.data as Riga[]) ?? []),
    avatars: ((a.data as { id: number; name: string; reference_urls: string[] | null }[]) ?? [])
      .map((x) => ({ id: x.id, name: x.name, conFoto: (x.reference_urls ?? []).length > 0 })),
    luoghi: ((l.data as Anagrafe) ?? []),
    ambienti: ((am.data as Anagrafe) ?? []),
  };
}

/**
 * Lo stato come testo per il modello.
 *
 * Va nel system prompt invece che dietro un tool di lettura: un giro in meno,
 * e soprattutto il modello non può chiedere una scena che non esiste — le ha
 * davanti tutte, con i numeri veri.
 */
export function descriviStato(st: Stato): string {
  const nome = (lista: { id: number; name: string }[], id: number | null) =>
    id ? (lista.find((x) => x.id === id)?.name ?? `#${id}`) : "—";
  const battute = st.scene.filter((s) => !s.parent_scene_id);
  const righe = battute.map((s) => {
    const inserti = st.scene.filter((b) => b.parent_scene_id === s.id);
    const parti = [
      `#${s.idx}`,
      s.beat ?? "—",
      `${s.duration_s}s`,
      `volto: ${nome(st.avatars, s.avatar_id)}`,
      `luogo: ${nome(st.luoghi, s.luogo_id)}`,
      `ambiente: ${nome(st.ambienti, s.ambiente_id)}`,
      `mani: ${s.shot ?? "non dette"}`,
      `regia: ${(s.prompt ?? "").trim() ? "sì" : "MANCA"}`,
      inserti.length ? `inserti: ${inserti.length}` : "",
      (s.speech ?? "").trim() ? `dice: "${(s.speech ?? "").trim().slice(0, 90)}"` : "muta",
    ].filter(Boolean);
    return parti.join(" · ");
  });
  return [
    `AD: «${st.progetto.name}» — ${battute.length} battute, ${st.scene.length - battute.length} inserti.`,
    `Serie: volto predefinito ${nome(st.avatars, st.progetto.avatar_id)}, ambiente ${nome(st.ambienti, st.progetto.ambiente_id)}, mondo degli inserti ${st.progetto.stile_broll || "come il resto dell'ad"}.`,
    ``,
    `AVATAR DEL BRAND: ${st.avatars.length ? st.avatars.map((a) => `${a.name}${a.conFoto ? "" : " (senza foto: cambierebbe faccia a ogni clip)"}`).join(", ") : "nessuno"}`,
    `LUOGHI: ${st.luoghi.length ? st.luoghi.map((l) => l.name).join(", ") : "nessuno"}`,
    `AMBIENTI: ${st.ambienti.length ? st.ambienti.map((a) => a.name).join(", ") : "nessuno"}`,
    ``,
    `LE SCENE:`,
    ...righe,
  ].join("\n");
}

// ─────────────────────────────────────────────────────────────
// L'esecuzione
// ─────────────────────────────────────────────────────────────

const perNome = (lista: { id: number; name: string }[], v: unknown): number | null | undefined => {
  const s = String(v ?? "").trim();
  if (!s) return null;                       // vuoto = togli
  const esatto = lista.find((x) => x.name.toLowerCase() === s.toLowerCase());
  if (esatto) return esatto.id;
  const parziale = lista.filter((x) => x.name.toLowerCase().includes(s.toLowerCase()));
  return parziale.length === 1 ? parziale[0].id : undefined; // ambiguo o inesistente
};

/** Le scene indicate, risolte in id veri di QUESTO progetto. */
function bersagli(st: Stato, input: Record<string, unknown>, soloBattute = true): Riga[] {
  const chieste = Array.isArray(input.scene) ? (input.scene as unknown[]).map(Number).filter((n) => Number.isFinite(n)) : [];
  const pool = soloBattute ? st.scene.filter((s) => !s.parent_scene_id) : st.scene;
  if (chieste.length === 0) return pool;
  return pool.filter((s) => chieste.includes(s.idx));
}

export async function esegui(
  nome: string, input: Record<string, unknown>, brand: string, progettoId: number,
): Promise<string> {
  const sb = getServerSupabase();
  const st = await leggiStato(progettoId, brand);
  if (!st) return "ERRORE: progetto inesistente.";
  const ora = new Date().toISOString();

  /** Scrive su un gruppo di scene e RILEGGE: una scrittura non verificata non è una scrittura. */
  const scriviSu = async (righe: Riga[], patch: Record<string, unknown>, racconta: (n: number) => string) => {
    if (righe.length === 0) return "Nessuna scena corrisponde: controlla i numeri.";
    const ids = righe.map((r) => r.id);
    const { error } = await sb.from("studio_scenes").update({ ...patch, updated_at: ora }).in("id", ids).eq("brand", brand);
    if (error) return `ERRORE: ${error.message}`;
    const { data } = await sb.from("studio_scenes").select("id").in("id", ids).eq("brand", brand);
    return racconta(((data as unknown[]) ?? []).length);
  };

  switch (nome) {
    case "assegna_volto": {
      const id = perNome(st.avatars, input.avatar);
      if (id === undefined) return `ERRORE: nessun avatar si chiama «${String(input.avatar)}». Ci sono: ${st.avatars.map((a) => a.name).join(", ") || "nessuno"}. Creane uno con crea_avatar.`;
      const righe = bersagli(st, input);
      const av = id ? st.avatars.find((a) => a.id === id) : null;
      const nota = av && !av.conFoto ? ` ATTENZIONE: «${av.name}» non ha foto di riferimento, quindi il volto cambierà a ogni clip finché non generi il suo ritratto.` : "";
      return scriviSu(righe, { avatar_id: id }, (n) => `Volto ${id ? `«${av?.name}»` : "tolto"} su ${n} scene (${righe.map((r) => r.idx).join(", ")}).${nota}`);
    }

    case "crea_avatar": {
      const nomeAv = String(input.nome ?? "").trim();
      const desc = String(input.descrizione ?? "").trim();
      if (!nomeAv || !desc) return "ERRORE: servono nome e descrizione.";
      if (st.avatars.some((a) => a.name.toLowerCase() === nomeAv.toLowerCase())) {
        return `«${nomeAv}» esiste già: usalo con assegna_volto invece di crearne un doppione.`;
      }
      const { data, error } = await sb.from("studio_avatars").insert({
        brand, name: nomeAv.slice(0, 120), description: desc.slice(0, 2000),
        vestiario: String(input.vestiario ?? "").trim().slice(0, 500) || null,
        reference_urls: [], status: "draft",
      }).select("id, name").maybeSingle();
      if (error || !data) return `ERRORE: ${error?.message ?? "creazione fallita"}`;
      const creato = data as { id: number; name: string };
      let coda = "";
      const chieste = Array.isArray(input.assegna_a) ? (input.assegna_a as unknown[]).map(Number) : [];
      if (chieste.length > 0) {
        const righe = st.scene.filter((s) => !s.parent_scene_id && chieste.includes(s.idx));
        coda = ` ${await scriviSu(righe, { avatar_id: creato.id }, (n) => `Assegnato a ${n} scene.`)}`;
      }
      return `Avatar «${creato.name}» creato (#${creato.id}). NON ha ancora un ritratto: genera la sua foto dal pannello avatar, altrimenti ogni clip gli darà una faccia diversa.${coda}`;
    }

    case "imposta_luogo": {
      const id = perNome(st.luoghi, input.luogo);
      if (id === undefined) return `ERRORE: nessun luogo si chiama «${String(input.luogo)}». Ci sono: ${st.luoghi.map((l) => l.name).join(", ") || "nessuno"}. I luoghi si creano dallo Storyboard (📍), perché le loro prove si generano e si pagano.`;
      const righe = bersagli(st, input);
      return scriviSu(righe, { luogo_id: id }, (n) => `Luogo ${id ? `«${st.luoghi.find((l) => l.id === id)?.name}»` : "tolto"} su ${n} scene.`);
    }

    case "imposta_ambiente": {
      const id = perNome(st.ambienti, input.ambiente);
      if (id === undefined) return `ERRORE: nessun ambiente si chiama «${String(input.ambiente)}». Ci sono: ${st.ambienti.map((a) => a.name).join(", ") || "nessuno"}.`;
      const righe = bersagli(st, input);
      return scriviSu(righe, { ambiente_id: id }, (n) => `Ambiente ${id ? `«${st.ambienti.find((a) => a.id === id)?.name}»` : "come la serie"} su ${n} scene.`);
    }

    case "imposta_serie": {
      const patch: Record<string, unknown> = { updated_at: ora };
      const fatte: string[] = [];
      if (input.avatar !== undefined) {
        const id = perNome(st.avatars, input.avatar);
        if (id === undefined) return `ERRORE: nessun avatar si chiama «${String(input.avatar)}».`;
        patch.avatar_id = id; fatte.push(`volto della serie: ${id ? st.avatars.find((a) => a.id === id)?.name : "nessuno"}`);
      }
      if (input.ambiente !== undefined) {
        const id = perNome(st.ambienti, input.ambiente);
        if (id === undefined) return `ERRORE: nessun ambiente si chiama «${String(input.ambiente)}».`;
        patch.ambiente_id = id; fatte.push(`ambiente della serie: ${id ? st.ambienti.find((a) => a.id === id)?.name : "nessuno"}`);
      }
      if (input.stile_inserti !== undefined) {
        const v = String(input.stile_inserti ?? "").trim();
        if (v && !STILI_BROLL.some((s) => s.id === v)) return `ERRORE: «${v}» non è un mondo visivo degli inserti. Ci sono: ${STILI_BROLL.map((s) => s.id).join(", ")}.`;
        patch.stile_broll = v || null; fatte.push(`mondo degli inserti: ${v || "come il resto dell'ad"}`);
      }
      if (fatte.length === 0) return "Non hai indicato niente da cambiare sulla serie.";
      const { error } = await sb.from("studio_projects").update(patch).eq("id", progettoId).eq("brand", brand);
      if (error) return `ERRORE: ${error.message}`;
      const { data } = await sb.from("studio_projects").select("id").eq("id", progettoId).eq("brand", brand).maybeSingle();
      return data ? `Serie aggiornata — ${fatte.join("; ")}.` : "ERRORE: rilettura fallita.";
    }

    case "aggiungi_inserto": {
      const madre = st.scene.find((s) => !s.parent_scene_id && s.idx === Number(input.scena));
      if (!madre) return `ERRORE: la scena ${String(input.scena)} non esiste in quest'ad.`;
      const cosa = String(input.cosa ?? "").trim();
      if (!cosa) return "ERRORE: manca cosa si vede nell'inserto.";
      const gia = st.scene.filter((b) => b.parent_scene_id === madre.id).length;
      if (gia >= 2) return `La scena ${madre.idx} ha già ${gia} inserti: più di così si perde chi parla.`;
      const acc = await sb.from("accounts").select("tipo_attivita").eq("brand", brand).maybeSingle();
      const mani = deduciMani({
        scelta: null, speech: null, regia: cosa, inserto: true,
        tipoAttivita: (acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita,
      });
      const { data, error } = await sb.from("studio_scenes").insert({
        brand, project_id: progettoId, parent_scene_id: madre.id, idx: madre.idx,
        beat: "B-roll", speech: null,
        duration_s: Math.min(6, Math.max(3, Math.round(Number(input.secondi) || madre.duration_s / 2))),
        audio_mode: "muta", shot: mani.mani, avatar_id: null,
        prompt: cosa, direttive: cosa,
        luogo_id: madre.luogo_id, ambiente_id: madre.ambiente_id,
        status: "draft",
      }).select("id").maybeSingle();
      if (error || !data) return `ERRORE: ${error?.message ?? "inserimento fallito"}`;
      return `Inserto appeso alla scena ${madre.idx} (mani: ${mani.mani}, ${mani.motivo}). Il frame e la clip si generano dallo Storyboard.`;
    }

    case "scrivi_regia": {
      const s = st.scene.find((x) => x.idx === Number(input.scena) && !x.parent_scene_id)
        ?? st.scene.find((x) => x.idx === Number(input.scena));
      if (!s) return `ERRORE: la scena ${String(input.scena)} non esiste in quest'ad.`;
      const regia = String(input.regia ?? "").trim();
      if (!regia) return "ERRORE: la regia è vuota.";
      // Su un inserto la regia è anche il testo del riquadro: restano uguali.
      const patch = s.parent_scene_id ? { prompt: regia, direttive: regia } : { prompt: regia };
      return scriviSu([s], patch, () => `Regia della scena ${s.idx} riscritta (${regia.length} caratteri).`);
    }

    case "riscrivi_battuta": {
      const s = st.scene.find((x) => x.idx === Number(input.scena) && !x.parent_scene_id);
      if (!s) return `ERRORE: la scena ${String(input.scena)} non esiste, o è un inserto (un inserto non parla).`;
      const testo = String(input.testo ?? "").trim();
      if (!testo) return "ERRORE: la battuta è vuota.";
      return scriviSu([s], { speech: testo }, () => `Battuta della scena ${s.idx} riscritta. La clip già girata dice ancora quella di prima: va rifatta o ridoppiata.`);
    }

    case "imposta_mani": {
      const mani = String(input.mani ?? "").trim();
      if (mani !== "prodotto" && mani !== "libere") return "ERRORE: le mani sono «prodotto» o «libere».";
      const righe = bersagli(st, input, false);
      return scriviSu(righe, { shot: mani }, (n) => `Mani «${mani}» su ${n} scene.`);
    }
  }
  return `ERRORE: strumento «${nome}» sconosciuto.`;
}
