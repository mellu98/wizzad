import "server-only";
import { leggiConto } from "@/lib/account";
import { toolConcesso } from "@/lib/perimetro";
import { getServerSupabase } from "@/lib/supabase";
import { leggiBudget } from "@/lib/studio/budget";
import { avviaImmagine, avviaVideo, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { generaImmagineScena, generaVideoScena } from "@/lib/studio/genera-scena";
import { cerca as cercaLibreria, type Media as MediaLib } from "@/lib/studio/libreria";
import { schedaClip } from "@/lib/studio/scheda-ai";
import { statoProvider } from "@/lib/studio/providers";
import { listaModelli, risolviModello } from "@/lib/studio/models";
import { capienzaFornitore } from "@/lib/studio/saldo";
import { rispondi } from "@/lib/domande";
import { listaVoci, sintetizzaVoce } from "@/lib/studio/elevenlabs";
import { STILI_AD, STILE_DEFAULT, stileById } from "@/lib/studio/styles";
import { mediana, valutaAd, type SoglieBrand } from "@/lib/ads/verdict";

// Gli strumenti che Jarvis espone al Claude del CEO via MCP.
//
// Il modello mentale: Claude Desktop è il regista, Jarvis è lo studio, KIE è
// la mano che disegna. Claude non deve sapere come si chiama un modello sul
// market di KIE né come si costruisce la richiesta: chiede una cosa in
// italiano, Jarvis traduce, prenota il budget e lancia il job.


export type McpTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  scrittura?: boolean;
};

const obj = (props: Record<string, unknown>, required: string[] = []) => ({
  type: "object", properties: props, required,
});
const str = (description: string) => ({ type: "string", description });
const numero = (description: string) => ({ type: "number", description });

export const MCP_TOOLS: McpTool[] = [
  {
    name: "stato_business",
    description: "Fotografia del brand collegato adesso: ordini, consegne, P&L del periodo, soglie CPA, accuratezza del tracciamento e cosa non torna. Parti sempre da qui.",
    inputSchema: obj({ giorni: numero("Finestra in giorni (default 30)") }),
  },
  {
    name: "domande",
    description: "Le domande operative con la risposta accanto, in ordine di quanto stanno costando adesso: sto guadagnando, che CPA posso pagare, quanto posso ancora spendere oggi, quale inserzione staccare, quanto devo incassare, quanto e' bloccato in giacenza, i dati sono aggiornati, posso fidarmi dell'attribuzione. Usalo come PRIMA chiamata quando il CEO chiede «come va» o «cosa devo fare»: e' il quadro completo in un colpo.",
    inputSchema: obj({ solo_problemi: { type: "boolean", description: "Solo le domande con qualcosa da fare" } }),
  },
  {
    name: "soglie_cpa",
    description: "Il CPA massimo sostenibile: break-even, target al margine impostato, ROAS target su Meta, la scomposizione voce per voce e la sensibilità al tasso di consegna.",
    inputSchema: obj({}),
  },
  {
    name: "ads_verdetti",
    description: "Le inserzioni Meta con i tre CPA (Meta, reale, consegnato), il tasso di consegna per inserzione e il verdetto calcolato: scala, tieni, modifica, stacca o in attesa.",
    inputSchema: obj({ solo_da_decidere: { type: "boolean", description: "Solo quelle con verdetto stacca o modifica" } }),
  },
  {
    name: "trackem_dati",
    description: "Tracciamento first-party: funnel, ordini attribuiti per sorgente e campagna, accuratezza dell'attribuzione.",
    inputSchema: obj({ giorni: numero("Finestra in giorni (default 28)") }),
  },
  {
    name: "bibbia_leggi",
    description: "Legge la Bibbia del brand: posizionamento, prodotto, avatar, competitor, strategia, art direction. È il contesto da cui parte ogni creatività.",
    inputSchema: obj({ path: str("Path della sezione, es. 02-avatar/dolori. Vuoto = indice di tutte le sezioni.") }),
  },
  {
    name: "bibbia_scrivi",
    description: "Scrive in una sezione NON bloccata della Bibbia. Se la sezione è bloccata deposita automaticamente una proposta per l'approvazione del CEO.",
    inputSchema: obj({
      path: str("Path esatto della sezione"),
      contenuto: str("Il testo da scrivere"),
      modo: { type: "string", enum: ["append", "replace"], description: "append (default) aggiunge in coda" },
    }, ["path", "contenuto"]),
    scrittura: true,
  },
  {
    name: "task_crea",
    description: "Crea un task operativo nella pipeline di wizzadd.ai, che gli agenti possono poi eseguire.",
    inputSchema: obj({
      titolo: str("Titolo concreto"),
      brief: str("Cosa produrre e dove finisce il risultato"),
      area: { type: "string", enum: ["mission","agents","planning","finance","commerce","fulfillment","marketing","integrations","data","knowledge","system"] },
    }, ["titolo"]),
    scrittura: true,
  },
  {
    name: "budget_ai",
    description: "Il budget AI di oggi: tetto giornaliero, quanto è prenotato, quanto speso, quanto resta. Controllalo PRIMA di lanciare generazioni.",
    inputSchema: obj({}),
  },
  {
    name: "studio_avatar_crea",
    description: "Registra un avatar (personaggio) con immagini di riferimento bloccate. È il record che garantisce lo stesso volto in tutte le clip: senza, ogni scena avrà una persona diversa.",
    inputSchema: obj({
      nome: str("Nome del personaggio"),
      descrizione: str("Aspetto, età, tono, come si veste, dove sta"),
      riferimenti: { type: "array", items: { type: "string" }, description: "URL delle immagini di riferimento (max 5)" },
      voce: str("Id o nome della voce da usare"),
    }, ["nome"]),
    scrittura: true,
  },
  {
    name: "studio_avatar_lista",
    description: "Gli avatar già registrati, con i loro riferimenti. Riusa sempre un avatar esistente invece di crearne uno nuovo per la stessa persona.",
    inputSchema: obj({}),
  },
  {
    name: "studio_progetto_crea",
    description: "Crea un progetto creativo: un'ad da produrre. Angolo, brief, formato e avatar.",
    inputSchema: obj({
      nome: str("Nome del progetto"),
      angolo: str("L'angolo di comunicazione, es. 'il partner non dorme più'"),
      brief: str("Cosa deve ottenere l'ad e a chi parla"),
      avatar_id: numero("Id dell'avatar da usare (da studio_avatar_lista)"),
      stile: { type: "string", enum: ["ugc","unboxing","podcast","skeleton","cartoon3d","claymation","animation2d","talking_object","vsl","singing"], description: "Formato dell'ad: entra in ogni generazione del progetto. Quale si adatta al brand lo dice la sua Bibbia (bibbia_leggi)." },
      formato: { type: "string", enum: ["9:16", "1:1", "16:9"], description: "Default 9:16" },
      riferimento: str("URL di un'ad di riferimento da cui è derivata"),
    }, ["nome"]),
    scrittura: true,
  },
  {
    name: "studio_storyboard_scrivi",
    description: "Scrive lo storyboard di un progetto: una scena per beat. Struttura consigliata: hook, problema, agitazione, dimostrazione, prova, offerta, cta. Sostituisce le scene esistenti.",
    inputSchema: obj({
      progetto_id: numero("Id del progetto"),
      scene: {
        type: "array",
        description: "Le scene in ordine",
        items: obj({
          beat: str("hook | problema | agitazione | dimostrazione | prova | offerta | cta"),
          speech: str("Il parlato della scena, in italiano, come lo direbbe una persona vera"),
          prompt: str("Regia: inquadratura, ambiente, azione, luce. Non descrivere il volto: ci pensa l'avatar."),
          durata: numero("Secondi, default 8"),
        }, ["speech", "prompt"]),
      },
    }, ["progetto_id", "scene"]),
    scrittura: true,
  },
  {
    name: "libreria_cerca",
    description: "Cerca nella libreria b-roll del brand: le clip già girate (generate dalle ads o caricate dal CEO). Restituisce durata, formato, se qualcuno parla e in quante ads è già stata usata. Usalo PRIMA di generare una clip nuova: quello che esiste già non si ripaga.",
    inputSchema: obj({
      testo: str("Cosa cerchi, in italiano: «il bite sul comodino», «mandibola anatomica»"),
      solo_mute: { type: "boolean", description: "Solo le clip senza parlato: le uniche usabili sotto una voce fuori campo" },
      secondi: numero("I secondi che la clip deve coprire, se ti serve che li copra"),
    }),
  },
  {
    name: "libreria_scheda",
    description: "Dà un nome italiano e dei tag alle clip della libreria che non ce l'hanno, leggendo il prompt con cui sono nate. Senza titolo italiano una clip non si trova cercando in italiano: è il passo che rende la libreria pescabile. Non sovrascrive mai un titolo scritto a mano.",
    inputSchema: obj({ max: numero("Quante clip schedare in questo giro (default 40)") }),
    scrittura: true,
  },
  {
    name: "studio_modelli",
    description: "Il catalogo dei motori generativi: quali app (KIE, Higgsfield) e quali modelli può usare lo Studio, con costo stimato, se accettano immagini di riferimento e qual è il predefinito. Chiamalo prima di generare se vuoi scegliere il motore invece di usare il predefinito.",
    inputSchema: obj({ tipo: { type: "string", enum: ["image", "video"], description: "Filtra per tipo" } }),
  },
  {
    name: "studio_modello_imposta",
    description: "Imposta quale modello usare: come predefinito globale, oppure solo per un progetto. Usa il model_id esatto restituito da studio_modelli.",
    inputSchema: obj({
      modello: str("model_id del catalogo, es. nano-banana-2 o kling-3.0/video"),
      progetto_id: numero("Se presente, la scelta vale solo per questo progetto; altrimenti diventa il predefinito globale"),
    }, ["modello"]),
    scrittura: true,
  },
  {
    name: "studio_genera_immagine",
    description: "Genera l'immagine di una scena, allegando automaticamente i riferimenti dell'avatar del progetto. Prenota il budget prima di partire: se non c'è capienza non parte e te lo dice. Se il modello scelto non accetta riferimenti la generazione viene rifiutata, perché il volto dell'avatar non sarebbe rispettato.",
    inputSchema: obj({
      scena_id: numero("Id della scena"),
      prompt: str("Sovrascrive il prompt della scena, se serve"),
      slot: { type: "string", enum: ["start", "end"], description: "Frame iniziale (default) o finale" },
      modello: str("model_id da usare (vedi studio_modelli); vuoto = modello del progetto o predefinito"),
    }, ["scena_id"]),
    scrittura: true,
  },
  {
    name: "studio_genera_video",
    description: "Genera la clip di una scena partendo dalla sua immagine iniziale (image-to-video). Richiede che l'immagine sia già stata generata: è il passaggio che tiene la coerenza.",
    inputSchema: obj({
      scena_id: numero("Id della scena"),
      prompt: str("Sovrascrive la regia della scena, se serve"),
      modello: str("model_id da usare (vedi studio_modelli); vuoto = modello del progetto o predefinito"),
    }, ["scena_id"]),
    scrittura: true,
  },
  {
    name: "studio_voci_lista",
    description: "Le voci ElevenLabs disponibili (catalogo + cloni del CEO). Serve per scegliere la voce di un progetto.",
    inputSchema: obj({}),
  },
  {
    name: "studio_genera_voce",
    description: "Sintetizza lo speech di una scena con ElevenLabs (abbonamento flat del CEO: non consuma il budget AI). L'audio finisce sulla scena e in libreria.",
    inputSchema: obj({
      scena_id: numero("Id della scena"),
      voce: str("Voice id ElevenLabs; vuoto = voce del progetto o predefinita"),
    }, ["scena_id"]),
    scrittura: true,
  },
  {
    name: "studio_stato",
    description: "Stato di un progetto: scene, immagini, clip, job in corso e costi. Aggiorna anche i job interrogando il provider, quindi usalo per sapere se una generazione è finita.",
    inputSchema: obj({ progetto_id: numero("Id del progetto. Vuoto = elenco progetti.") }),
  },
  {
    name: "studio_genera_libera",
    description: "Il tavolo da disegno (/studio/genera): una o più immagini da un prompt libero, senza progetto né scena. Il prompt va al motore parola per parola — nessuno stile anteposto, nessun blocco aggiunto. Serve per foto prodotto, illustrazioni, still per una landing. Riferimenti opzionali (URL pubblici di immagini: il prodotto vero, un avatar) solo con un modello che li accetta (vedi studio_modelli). Prenota il budget prima di partire; il risultato entra in libreria e si legge con studio_libreria.",
    inputSchema: obj({
      prompt: str("Cosa si deve vedere, parola per parola. In inglese per i motori di immagini."),
      formato: { type: "string", enum: ["9:16", "1:1", "16:9", "3:4", "4:3"], description: "Default 1:1" },
      quante: numero("Quante varianti, 1-4 (default 1)"),
      riferimenti: { type: "array", items: { type: "string" }, description: "URL pubblici di immagini di riferimento (max 8)" },
      modello: str("model_id da usare (vedi studio_modelli); vuoto = predefinito"),
    }, ["prompt"]),
    scrittura: true,
  },
  {
    name: "studio_libreria",
    description: "Le immagini nate dal tavolo da disegno (studio_genera_libera) con il loro URL, prompt e modello, più i job ancora in volo o falliti. Aggiorna prima i job interrogando il provider: chiamalo un minuto dopo aver generato.",
    inputSchema: obj({ quante: numero("Quante immagini elencare (default 20, max 80)") }),
  },
];

// ── esecuzione ─────────────────────────────────────────────────────────────

const eur = (n: number) => n.toFixed(2).replace(".", ",") + " €";

/** I primi sette caratteri del commit che sta servendo la richiesta, quando
 *  la piattaforma lo dichiara. Vuoto in locale, e va bene: è una diagnosi,
 *  non un dato — nessuna decisione ci si appoggia sopra. */
const build = () => (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
const pct = (n: number | null | undefined, d = 1) =>
  n == null ? "n/d" : (100 * Number(n)).toFixed(d).replace(".", ",") + "%";

/**
 * Esegue uno strumento MCP per conto di una chiave.
 *
 * Il brand arriva da chi chiama — cioè dalla chiave — e non dal cookie: una
 * richiesta MCP non ha sessione, e prendere il brand predefinito vorrebbe
 * dire servire i dati di un tenant a chiunque.
 */
export async function eseguiTool(name: string, args: Record<string, unknown>, brand: string): Promise<string> {
  // Seconda rete: chiunque chiami (server MCP, assistente, un chiamante
  // scritto domani), uno strumento fuori dai moduli del brand non gira.
  {
    const conto = await leggiConto(brand).catch(() => null);
    const moduli = new Set(conto && !conto.errore ? conto.moduli ?? [] : []);
    if (!toolConcesso(name, moduli)) return `Strumento non disponibile: ${name}`;
  }
  const BRAND = brand;
  const sb = getServerSupabase();

  switch (name) {
    case "stato_business": {
      const giorni = Math.min(Math.max(Number(args.giorni) || 30, 1), 365);
      const da = new Date(Date.now() - giorni * 864e5).toISOString();
      const [ord, sog, acc, prov, bud] = await Promise.all([
        sb.from("v_order_economics").select("is_delivered, is_terminal, had_giacenza, realized_revenue, total_non_ad_cost, gross_order_value").eq("brand", BRAND).gte("acquisition_date", da.slice(0, 10)),
        sb.from("v_cpa_target").select("*").eq("brand", BRAND).maybeSingle(),
        sb.from("v_trackem_accuracy").select("ordini_totali, ordini_attribuiti").eq("brand", BRAND).gte("giorno", da.slice(0, 10)),
        statoProvider(),
        leggiBudget(),
      ]);
      const o = (ord.data as Record<string, number | boolean>[]) ?? [];
      const s = sog.data as Record<string, unknown> | null;
      const a = (acc.data as { ordini_totali: number; ordini_attribuiti: number }[]) ?? [];
      const tot = a.reduce((x, r) => x + Number(r.ordini_totali), 0);
      const attr = a.reduce((x, r) => x + Number(r.ordini_attribuiti), 0);
      const revenue = o.reduce((x, r) => x + Number(r.realized_revenue ?? 0), 0);
      const costi = o.reduce((x, r) => x + Number(r.total_non_ad_cost ?? 0), 0);

      return [
        `STATO ${BRAND.toUpperCase()} — ultimi ${giorni} giorni`,
        ``,
        `Ordini acquisiti: ${o.length} · consegnati: ${o.filter((r) => r.is_delivered).length} · giacenze: ${o.filter((r) => r.had_giacenza).length}`,
        `Tasso di consegna: ${pct(s?.delivery_rate as number)}`,
        `Fatturato incassato: ${eur(revenue)} · costi non-ads: ${eur(costi)} · margine prima delle ads: ${eur(revenue - costi)}`,
        ``,
        `SOGLIE`,
        `CPA break-even: ${eur(Number(s?.cpa_breakeven ?? 0))} — oltre questo si perde denaro`,
        `CPA target (margine ${pct(s?.target_net_margin as number, 0)}): ${eur(Number(s?.cpa_target ?? 0))}`,
        `ROAS target su Meta: ${s?.roas_target_meta ?? "n/d"}×`,
        `CPA reale attuale: ${s?.cpa_reale != null ? eur(Number(s.cpa_reale)) : "n/d"} · margine netto attuale: ${pct(s?.margine_netto_attuale as number)}`,
        s?.costi_fissi_mancanti ? `ATTENZIONE: nessun costo ricorrente configurato, la soglia è ottimista.` : ``,
        ``,
        `TRACCIAMENTO`,
        `Ordini attribuiti: ${attr} su ${tot} (${tot ? pct(attr / tot) : "n/d"})`,
        ``,
        `STUDIO`,
        `Provider: ${prov.dettaglio}`,
        `Budget AI della settimana: tetto ${eur(bud.weekly_cap)} · speso ${eur(bud.speso)} · residuo ${eur(bud.residuo)}`,
        `Affidabilità dati: ${s?.confidence ?? "n/d"}%`,
      ].filter(Boolean).join("\n");
    }

    case "domande": {
      const { risposte } = await rispondi();
      const righe = args.solo_problemi === true
        ? risposte.filter((r) => r.stato === "male" || r.stato === "attenzione" || r.stato === "manca")
        : risposte;
      if (righe.length === 0) return "Niente da segnalare: tutte le soglie sono rispettate.";
      const seg: Record<string, string> = { male: "COSTA", attenzione: "GUARDA", manca: "MANCA", ok: "ok" };
      return [
        "QUADRO OPERATIVO",
        ...righe.map((r) => [
          `[${seg[r.stato]}] ${r.domanda}`,
          `  ${r.risposta}`,
          r.azione ? `  → ${r.azione}` : "",
          r.dove ? `  dove: ${r.dove.label} (${r.dove.href})` : "",
        ].filter(Boolean).join("\n")),
      ].join("\n\n");
    }

    case "soglie_cpa": {
      const [t, sens] = await Promise.all([
        sb.from("v_cpa_target").select("*").eq("brand", BRAND).maybeSingle(),
        sb.from("v_cpa_sensitivity").select("*").eq("brand", BRAND).order("delta_pt"),
      ]);
      const s = t.data as Record<string, unknown> | null;
      if (!s) return "Non ci sono ancora ordini da cui ricavare le soglie.";
      const n = (k: string) => Number(s[k] ?? 0);
      const righe = ((sens.data as Record<string, unknown>[]) ?? []).map(
        (r) => `  ${Number(r.delta_pt) > 0 ? "+" : ""}${r.delta_pt} punti → consegna ${pct(r.delivery_rate_ipotesi as number)} · CPA target ${eur(Number(r.cpa_target_ipotesi))}`
      );
      return [
        `SOGLIE — calcolate su ${s.n_acq} ordini acquisiti negli ultimi ${s.lookback_days} giorni`,
        ``,
        `CPA break-even: ${eur(n("cpa_breakeven"))}`,
        `CPA target (margine ${pct(n("target_net_margin"), 0)}): ${eur(n("cpa_target"))}`,
        `ROAS target su Meta: ${s.roas_target_meta}× (AOV lordo ${eur(n("aov_lordo"))})`,
        ``,
        `SCOMPOSIZIONE per ordine acquisito`,
        `  Fatturato incassato      ${eur(n("r_acq"))}`,
        `  − prodotto               ${eur(n("cogs_acq"))}`,
        `  − spedizione             ${eur(n("spedizione_acq"))}`,
        `  − giacenze               ${eur(n("giacenza_acq"))}`,
        `  − resi                   ${eur(n("reso_acq"))}`,
        `  − fee                    ${eur(n("fee_acq"))}`,
        `  − altri variabili        ${eur(n("altri_acq"))}`,
        `  − costi fissi            ${eur(n("cfix_acq"))}${s.costi_fissi_mancanti ? "  ← NON CONFIGURATI, soglia ottimista" : ""}`,
        ``,
        `SENSIBILITÀ al tasso di consegna (oggi ${pct(n("delivery_rate"))})`,
        ...righe,
        ``,
        `Tutto è normalizzato per ordine ACQUISITO: la resa della consegna è già dentro questi numeri.`,
      ].join("\n");
    }

    case "ads_verdetti": {
      const [w, t] = await Promise.all([
        sb.from("v_ads_window").select("*").eq("brand", BRAND),
        sb.from("v_cpa_target").select("cpa_target, cpa_breakeven, delivery_rate, kill_multiple, min_orders_for_verdict").eq("brand", BRAND).maybeSingle(),
      ]);
      const rows = (w.data as Record<string, unknown>[]) ?? [];
      if (rows.length === 0) return "Nessun dato per inserzione. Serve una sincronizzazione Meta a livello ad (pulsante 'Aggiorna da Meta' in Track'em → Inserzioni).";
      const s = t.data as Record<string, number> | null;
      const soglie: SoglieBrand = {
        cpaTarget: Number(s?.cpa_target ?? 0),
        cpaBreakeven: Number(s?.cpa_breakeven ?? 0),
        killMultiple: Number(s?.kill_multiple ?? 2),
        minOrdini: Number(s?.min_orders_for_verdict ?? 3),
        deliveryRate: s?.delivery_rate != null ? Number(s.delivery_rate) : null,
        ctrMediana: mediana(rows.map((r) => (r.ctr != null ? Number(r.ctr) : null))),
        cpmMediana: mediana(rows.map((r) => (r.cpm != null ? Number(r.cpm) : null))),
        cvrMediana: mediana(rows.map((r) => (r.cvr != null ? Number(r.cvr) : null))),
      };
      const soloDaDecidere = args.solo_da_decidere === true;
      const out = rows.map((r) => {
        const e = valutaAd({
          ad_id: String(r.ad_id), spend: Number(r.spend ?? 0),
          ordini_reali: Number(r.ordini_reali ?? 0), meta_purchases: Number(r.meta_purchases ?? 0),
          consegnati: Number(r.consegnati ?? 0), terminali: Number(r.terminali ?? 0),
          impressions: Number(r.impressions ?? 0), link_clicks: Number(r.link_clicks ?? 0),
          frequency: r.frequency != null ? Number(r.frequency) : null,
          ctr: r.ctr != null ? Number(r.ctr) : null,
          cpm: r.cpm != null ? Number(r.cpm) : null,
          cvr: r.cvr != null ? Number(r.cvr) : null,
          delivery_rate_ad: r.delivery_rate_ad != null ? Number(r.delivery_rate_ad) : null,
          effective_status: (r.effective_status as string) ?? null,
        }, soglie);
        return { r, e };
      })
        .filter(({ e }) => !soloDaDecidere || e.verdetto === "stacca" || e.verdetto === "modifica")
        .sort((a, b) => Number(b.r.spend) - Number(a.r.spend))
        .map(({ r, e }) => [
          `${r.ad_name ?? r.ad_id} [${r.effective_status ?? "?"}] → ${e.verdetto.toUpperCase()}`,
          `  spesa ${eur(Number(r.spend))} · CPA Meta ${r.cpa_meta ? eur(Number(r.cpa_meta)) : "n/d"} · CPA reale ${r.cpa_reale ? eur(Number(r.cpa_reale)) : "n/d"} · CPA consegnato ${r.cpa_consegnato ? eur(Number(r.cpa_consegnato)) : "n/d"} · consegna ${pct(r.delivery_rate_ad as number)}`,
          `  ${e.motivo}`,
          `  → ${e.azione}`,
        ].join("\n"));

      return [
        `INSERZIONI — target ${eur(soglie.cpaTarget)} · break-even ${eur(soglie.cpaBreakeven)}`,
        ``,
        ...(out.length ? out : ["Nessuna inserzione con questi filtri."]),
      ].join("\n\n");
    }

    case "trackem_dati": {
      const giorni = Math.min(Math.max(Number(args.giorni) || 28, 1), 365);
      const da = new Date(Date.now() - giorni * 864e5).toISOString().slice(0, 10);
      const [d, s, a] = await Promise.all([
        sb.from("v_trackem_daily").select("*").eq("brand", BRAND).gte("giorno", da),
        sb.from("v_trackem_source_daily").select("*").eq("brand", BRAND).gte("giorno", da),
        sb.from("v_trackem_accuracy").select("*").eq("brand", BRAND).gte("giorno", da),
      ]);
      const dd = (d.data as Record<string, number>[]) ?? [];
      const sum = (k: string) => dd.reduce((x, r) => x + Number(r[k] ?? 0), 0);
      const perSorgente = new Map<string, { ordini: number; revenue: number }>();
      for (const r of ((s.data as Record<string, unknown>[]) ?? [])) {
        const k = String(r.source);
        const cur = perSorgente.get(k) ?? { ordini: 0, revenue: 0 };
        cur.ordini += Number(r.ordini ?? 0); cur.revenue += Number(r.revenue ?? 0);
        perSorgente.set(k, cur);
      }
      const acc = (a.data as Record<string, number>[]) ?? [];
      const tot = acc.reduce((x, r) => x + Number(r.ordini_totali ?? 0), 0);
      const att = acc.reduce((x, r) => x + Number(r.ordini_attribuiti ?? 0), 0);
      if (dd.length === 0) return "Track'em non ha ancora ricevuto eventi: lo script non è installato sul negozio.";
      return [
        `TRACK'EM — ultimi ${giorni} giorni`,
        `Visitatori ${sum("visitatori")} · sessioni ${sum("sessioni")} · carrelli ${sum("add_to_cart")} · checkout ${sum("initiate_checkout")} · acquisti ${sum("purchase")}`,
        ``,
        `Fatturato attribuito per sorgente:`,
        ...[...perSorgente.entries()].map(([k, v]) => `  ${k}: ${v.ordini} ordini · ${eur(v.revenue)}`),
        ``,
        `Accuratezza: ${att} ordini agganciati su ${tot} (${tot ? pct(att / tot) : "n/d"})`,
      ].join("\n");
    }

    case "bibbia_leggi": {
      const path = String(args.path ?? "").trim();
      if (!path) {
        const { data } = await sb.from("bibbia_sections").select("path, title, locked, content").eq("brand", BRAND).is("folder_id", null).order("path");
        const rows = (data as { path: string; title: string; locked: boolean; content: string | null }[]) ?? [];
        return ["INDICE BIBBIA", ...rows.map((r) => `${r.locked ? "🔒" : "  "} ${r.path} — ${r.title} (${(r.content ?? "").trim().length ? "compilata" : "vuota"})`)].join("\n");
      }
      const { data } = await sb.from("bibbia_sections").select("path, title, content, locked").eq("brand", BRAND).eq("path", path).is("folder_id", null).maybeSingle();
      const r = data as { path: string; title: string; content: string | null; locked: boolean } | null;
      if (!r) return `Sezione "${path}" inesistente. Chiedi l'indice senza path.`;
      return `${r.path} — ${r.title}${r.locked ? " (BLOCCATA)" : ""}\n\n${r.content ?? "(vuota)"}`;
    }

    case "bibbia_scrivi": {
      const path = String(args.path ?? "").trim();
      const contenuto = String(args.contenuto ?? "").trim();
      if (!path || !contenuto) return "Errore: path e contenuto sono obbligatori.";
      const { data } = await sb.from("bibbia_sections").select("id, content, locked, title").eq("brand", BRAND).eq("path", path).is("folder_id", null).maybeSingle();
      const sec = data as { id: number; content: string | null; locked: boolean; title: string } | null;
      if (!sec) return `Sezione "${path}" inesistente.`;

      if (sec.locked) {
        const ins = await sb.from("bibbia_proposals").insert({
          brand: BRAND, section_path: path, section_title: sec.title,
          title: "Proposta da Claude (MCP)", proposed_content: contenuto,
          rationale: "Depositata via MCP: la sezione è bloccata e richiede la tua approvazione.",
          source_agent: "mcp",
        }).select("id").single();
        if (ins.error) return `Errore nel deposito della proposta: ${ins.error.message}`;
        return `La sezione "${path}" è bloccata: ho depositato una proposta (id ${(ins.data as { id: number }).id}) nel Centro Approvazioni. Non è stato scritto nulla.`;
      }

      const modo = String(args.modo ?? "append");
      const prev = sec.content ?? "";
      const next = modo === "replace" || !prev.trim() ? contenuto : `${prev.trim()}\n\n${contenuto}`;
      if (prev.trim()) {
        await sb.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Backup Bibbia ${path} (pre-scrittura MCP)`, body: prev.slice(0, 4000) });
      }
      const w = await sb.from("bibbia_sections").update({ content: next }).eq("id", sec.id).eq("brand", BRAND);
      if (w.error) return `Errore scrittura: ${w.error.message}`;
      const v = await sb.from("bibbia_sections").select("content").eq("id", sec.id).eq("brand", BRAND).maybeSingle();
      if ((v.data as { content: string } | null)?.content !== next) return "Errore: verifica dopo la scrittura fallita.";
      return `Scritto e verificato in ${path} (${modo}).`;
    }

    case "task_crea": {
      const titolo = String(args.titolo ?? "").trim();
      if (!titolo) return "Errore: titolo obbligatorio.";
      const { data, error } = await sb.from("hermes_tasks").insert({
        brand: BRAND, title: titolo.slice(0, 200), brief: String(args.brief ?? "") || null,
        area: String(args.area ?? "planning"), status: "todo", priority: 5,
      }).select("id, title").single();
      if (error) return `Errore: ${error.message}`;
      const t = data as { id: number; title: string };
      return `Task #${t.id} creato: "${t.title}". Lo trovi nella pipeline di wizzadd.ai.`;
    }

    case "budget_ai": {
      const b = await leggiBudget();
      const prov = await statoProvider();
      if (b.weekly_cap <= 0) {
        return `Budget AI non impostato: il tetto settimanale è a zero, quindi nessuna generazione può partire. Impostalo in wizzadd.ai → Studio.\n\nProvider: ${prov.dettaglio}`;
      }
      return [
        `BUDGET AI DELLA SETTIMANA` + (b.inizio ? ` (dal ${b.inizio}${b.ancorata ? ", ciclo del brand" : ", ultimi 7 giorni"})` : ""),
        `Tetto: ${eur(b.weekly_cap)}`,
        `Prenotato (job in corso): ${eur(b.prenotato)}`,
        `Speso: ${eur(b.speso)} su ${b.operazioni} operazioni`,
        `Residuo: ${eur(b.residuo)} — sta mordendo ${b.morde === "saldo" ? "il saldo crediti" : "il tetto"}`,
        `Modalità autonoma: ${b.autonomous ? "attiva" : "spenta"}`,
        ``,
        `Provider: ${prov.dettaglio}`,
      ].join("\n");
    }

    case "studio_avatar_crea": {
      const nome = String(args.nome ?? "").trim();
      if (!nome) return "Errore: nome obbligatorio.";
      const rif = Array.isArray(args.riferimenti) ? (args.riferimenti as string[]).filter((x) => typeof x === "string").slice(0, 5) : [];
      const { data, error } = await sb.from("studio_avatars").upsert({
        brand: BRAND, name: nome, description: String(args.descrizione ?? "") || null,
        reference_urls: rif, voice_id: String(args.voce ?? "") || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "brand,name" }).select("id, name").single();
      if (error) return `Errore: ${error.message}`;
      const a = data as { id: number; name: string };
      return [
        `Avatar #${a.id} "${a.name}" registrato con ${rif.length} immagini di riferimento.`,
        rif.length === 0
          ? `ATTENZIONE: senza riferimenti la coerenza del volto non è garantita. Genera prima un'immagine del personaggio e registrala qui: è il passaggio che fa la differenza fra un'ad credibile e una che sembra AI.`
          : `Ogni generazione di questo progetto partirà da questi riferimenti.`,
      ].join("\n");
    }

    case "studio_avatar_lista": {
      const { data } = await sb.from("studio_avatars").select("id, name, description, reference_urls, voice_id, status").eq("brand", BRAND).order("id");
      const rows = (data as Record<string, unknown>[]) ?? [];
      if (rows.length === 0) return "Nessun avatar registrato. Creane uno con studio_avatar_crea prima di produrre un'ad.";
      return rows.map((r) =>
        `#${r.id} ${r.name} — ${r.description ?? "senza descrizione"}\n  riferimenti: ${(r.reference_urls as string[])?.length ?? 0} · voce: ${r.voice_id ?? "n/d"}`
      ).join("\n");
    }

    case "studio_progetto_crea": {
      const nome = String(args.nome ?? "").trim();
      if (!nome) return "Errore: nome obbligatorio.";
      const { data, error } = await sb.from("studio_projects").insert({
        brand: BRAND, name: nome.slice(0, 160),
        angle: String(args.angolo ?? "") || null,
        brief: String(args.brief ?? "") || null,
        reference_url: String(args.riferimento ?? "") || null,
        style: STILI_AD.some((x) => x.id === String(args.stile)) ? String(args.stile) : STILE_DEFAULT,
        aspect_ratio: String(args.formato ?? "9:16"),
        avatar_id: Number(args.avatar_id) || null,
        status: "draft",
      }).select("id, name").single();
      if (error) return `Errore: ${error.message}`;
      const p = data as { id: number; name: string };
      return `Progetto #${p.id} "${p.name}" creato. Ora scrivi lo storyboard con studio_storyboard_scrivi (progetto_id ${p.id}).`;
    }

    case "studio_storyboard_scrivi": {
      const pid = Number(args.progetto_id);
      const scene = Array.isArray(args.scene) ? args.scene as Record<string, unknown>[] : [];
      if (!pid || scene.length === 0) return "Errore: progetto_id e almeno una scena sono obbligatori.";
      const prog = await sb.from("studio_projects").select("id, aspect_ratio").eq("id", pid).eq("brand", BRAND).maybeSingle();
      if (!prog.data) return `Progetto ${pid} inesistente.`;

      // Il tetto è dichiarato: un copione da 26 battute tagliato a 20 in
      // silenzio è un'ad senza CTA, scoperta dopo aver generato le clip.
      const MAX_SCENE = 40;
      if (scene.length > MAX_SCENE) return `Errore: ${scene.length} scene, il massimo è ${MAX_SCENE}. Accorpa le battute più corte e riprova: non ne scrivo nessuna piuttosto che tagliare la coda dell'ad.`;
      await sb.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);
      const righe = scene.map((s, i) => ({
        brand: BRAND, project_id: pid, idx: i + 1,
        beat: String(s.beat ?? "") || null,
        speech: String(s.speech ?? "") || null,
        prompt: String(s.prompt ?? "") || null,
        duration_s: Math.min(Math.max(Number(s.durata) || 8, 2), 30),
        status: "draft",
      }));
      // audit-tenant: ok — `righe` porta `brand: BRAND` (map qui sopra).
      const { error } = await sb.from("studio_scenes").insert(righe);
      if (error) return `Errore: ${error.message}`;
      await sb.from("studio_projects").update({ status: "producing", updated_at: new Date().toISOString() }).eq("id", pid).eq("brand", BRAND);

      const back = await sb.from("studio_scenes").select("id, idx, beat").eq("brand", BRAND).eq("project_id", pid).order("idx");
      const s = (back.data as { id: number; idx: number; beat: string | null }[]) ?? [];
      return [
        `Storyboard scritto: ${s.length} scene.`,
        ...s.map((x) => `  scena ${x.idx} (id ${x.id}) — ${x.beat ?? "senza beat"}`),
        ``,
        `Ora genera le immagini con studio_genera_immagine (una per scena), poi le clip con studio_genera_video.`,
      ].join("\n");
    }

    case "studio_genera_immagine": {
      // La generazione di una scena passa da UNA porta: `generaImmagineScena`,
      // la stessa del bottone e della coda. Qui dentro c'era una seconda
      // versione scritta a mano — prompt montato diversamente, niente mani,
      // niente luogo, niente ambiente, niente riferimenti della scena — e
      // una seconda versione è un secondo posto in cui i bug si nascondono.
      const sid = Number(args.scena_id);
      if (!sid) return "Errore: scena_id obbligatorio.";
      const r = await generaImmagineScena(sid, {
        prompt: (args.prompt as string) ?? null,
        slot: args.slot === "end" ? "end" : "start",
        modello: (args.modello as string) ?? null,
      });
      if (!r.ok) return `Non parte: ${r.error}`;
      // La risposta dice solo quello che la porta restituisce davvero:
      // `provider` e `external_id` non escono da lì, e stampare «undefined»
      // è peggio che non scrivere niente — sembra un motore che non c'è.
      return [
        `Generazione avviata${r.modello ? ` con ${r.modello}` : ""} — job ${r.job_id}.`,
        `Costo prenotato: ${eur(Number(r.stima))} · budget residuo: ${eur(Number(r.residuo))}`,
        r.avviso ? String(r.avviso) : null,
        `Il risultato arriva da solo sulla scena: rileggila con studio_stato.`,
      ].filter(Boolean).join("\n");
    }

    case "studio_genera_video": {
      // Stessa porta del frame, e per la stessa ragione. Qui dentro la
      // versione scritta a mano faceva parlare OGNI clip in italiano col
      // lip-sync — ignorando `audio_mode`, le direttive della scena e il
      // motore silenzioso: un'ad a voce fuori campo usciva piena di teste
      // parlanti, e a quattro volte il prezzo.
      const sid = Number(args.scena_id);
      if (!sid) return "Errore: scena_id obbligatorio.";
      const r = await generaVideoScena(sid, {
        prompt: (args.prompt as string) ?? null,
        modello: (args.modello as string) ?? null,
      });
      if (!r.ok) return `Non parte: ${r.error}`;
      // La risposta dice solo quello che la porta restituisce davvero:
      // `provider` e `external_id` non escono da lì, e stampare «undefined»
      // è peggio che non scrivere niente — sembra un motore che non c'è.
      return [
        `Clip in generazione${r.modello ? ` con ${r.modello}` : ""} — job ${r.job_id}.`,
        `Costo prenotato: ${eur(Number(r.stima))} · budget residuo: ${eur(Number(r.residuo))}`,
        r.avviso ? String(r.avviso) : null,
        `I video richiedono qualche minuto: controlla con studio_stato.`,
      ].filter(Boolean).join("\n");
    }

    case "libreria_cerca": {
      const { data } = await sb.from("studio_assets")
        .select("id, url, kind, titolo, prompt, tag, durata_s, larghezza, altezza, parlato, style, diritti, archiviata, source, project_id")
        .eq("brand", BRAND).eq("kind", "video").eq("archiviata", false).limit(500);
      const usi = await sb.from("v_media_usi").select("asset_id, ads").eq("brand", BRAND);
      const mappa = new Map<number, number>(
        (((usi.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]),
      );
      const lib = ((data as unknown as MediaLib[]) ?? []).map((m) => ({ ...m, usi: mappa.get(m.id) ?? 0 }));
      const r = cercaLibreria(lib, {
        testo: String(args.testo ?? ""),
        secondi: args.secondi ? Number(args.secondi) : null,
        // Il filtro della voce fuori campo è il più importante, e va CHIESTO:
        // acceso di default escluderebbe in silenzio tutto il parlato quando
        // si sta solo cercando materiale.
        voceFuoriCampo: args.solo_mute === true,
        pubblica: false,
      });
      if (r.length === 0) return "Niente in libreria per questa ricerca. Se cerchi in italiano e la libreria è fatta di clip generate, prova prima libreria_scheda: senza un titolo italiano non si trovano.";
      return [
        `LIBRERIA — ${r.length} clip pertinenti (su ${lib.length})`,
        ...r.slice(0, 20).map((c) => {
          const m = c.media;
          return [
            `#${m.id} · ${Math.round(c.punteggio * 100)}% · ${m.titolo ?? (m.prompt ?? "").slice(0, 60)}`,
            `   ${m.durata_s ?? "?"}s${c.copre ? "" : ` (mancano ${c.manca}s)`} · ${m.parlato === false ? "muta" : m.parlato === true ? "parlata" : "non sappiamo se parla"}${m.usi ? ` · in ${m.usi} ads` : ""}`,
            `   ${m.url}`,
          ].join("\n");
        }),
      ].join("\n");
    }

    case "libreria_scheda": {
      const r = await schedaClip({ max: args.max ? Number(args.max) : undefined });
      if (!r.ok) return `Non riuscita: ${r.error}`;
      return r.scritte === 0
        ? `Nessuna clip da schedare fra le ${r.lette} lette: hanno già un nome.`
        : `${r.scritte} clip schedate su ${r.lette} lette. Ora si trovano cercando in italiano.`;
    }

    case "studio_modelli": {
      const tipo = args.tipo === "image" || args.tipo === "video" ? args.tipo : undefined;
      const modelli = await listaModelli(tipo);
      if (modelli.length === 0) return "Catalogo vuoto: nessun modello configurato in Integrazioni → Modelli.";
      return [
        "MOTORI DISPONIBILI",
        "(model_id — app — costo stimato — riferimenti — stato)",
        ...modelli.map((m) => [
          m.model_id,
          m.provider,
          eur(m.stima),
          m.ref_field ? `riferimenti ok, max ${m.ref_max} (${m.ref_field})` : "NESSUN riferimento: non tiene il volto dell'avatar",
          m.kind,
          m.is_default ? "PREDEFINITO" : "",
          m.enabled ? "" : "disattivato",
        ].filter(Boolean).join(" · ")),
        "",
        "Passa il model_id nel campo `modello` di studio_genera_immagine / studio_genera_video,",
        "oppure fissalo con studio_modello_imposta.",
      ].join("\n");
    }

    case "studio_modello_imposta": {
      const chiave = String(args.modello ?? "").trim();
      if (!chiave) return "Errore: `modello` obbligatorio (usa il model_id di studio_modelli).";
      const { data } = await sb.from("ai_models").select("id, kind, label, model_id, enabled").eq("model_id", chiave).eq("brand", BRAND).maybeSingle();
      const m = data as { id: number; kind: string; label: string; model_id: string; enabled: boolean } | null;
      if (!m) return `Modello "${chiave}" non è nel catalogo. Chiama studio_modelli per l'elenco esatto.`;
      if (!m.enabled) return `"${m.model_id}" è disattivato nel catalogo: attivalo in Integrazioni → Modelli.`;

      const pid = Number(args.progetto_id) || null;
      if (pid) {
        const campo = m.kind === "image" ? "image_model_id" : "video_model_id";
        const { error } = await sb.from("studio_projects").update({ [campo]: m.id, updated_at: new Date().toISOString() })
          .eq("id", pid).eq("brand", BRAND);
        if (error) return `Errore: ${error.message}`;
        const back = await sb.from("studio_projects").select(campo).eq("id", pid).eq("brand", BRAND).maybeSingle();
        const scritto = (back.data as Record<string, unknown> | null)?.[campo];
        return scritto === m.id
          ? `Progetto ${pid}: le ${m.kind === "image" ? "immagini" : "clip"} useranno ${m.label} (${m.model_id}). Verificato in lettura.`
          : `Scrittura non confermata dalla rilettura: controlla il progetto ${pid}.`;
      }

      await sb.from("ai_models").update({ is_default: false }).eq("brand", BRAND).eq("kind", m.kind).eq("is_default", true);
      const { error } = await sb.from("ai_models").update({ is_default: true, updated_at: new Date().toISOString() }).eq("id", m.id).eq("brand", BRAND);
      if (error) return `Errore: ${error.message}`;
      return `${m.label} (${m.model_id}) è ora il modello ${m.kind === "image" ? "immagini" : "video"} predefinito per tutti i progetti.`;
    }

    case "studio_voci_lista": {
      const r = await listaVoci();
      if (!r.ok) return r.error ?? "ElevenLabs non configurato";
      if (r.voci.length === 0) return "Nessuna voce sull'account ElevenLabs.";
      return ["VOCI ELEVENLABS", ...r.voci.map((v) =>
        `${v.voice_id} — ${v.name}${v.category === "cloned" ? " (clone)" : ""}`)].join("\n");
    }

    case "studio_genera_voce": {
      const sid = Number(args.scena_id);
      if (!sid) return "Errore: scena_id obbligatorio.";
      const { data, error } = await sb.from("studio_scenes")
        .select("id, speech, voice_id, studio_projects!project_id(voice_id)")
        .eq("id", sid).eq("brand", BRAND).maybeSingle();
      if (error) return `Errore: lettura della scena non riuscita (${error.message}).`;
      const sc = data as (Record<string, unknown> & { studio_projects?: { voice_id: string | null } }) | null;
      if (!sc) return `Scena ${sid} inesistente.`;
      const r = await sintetizzaVoce({
        testo: String(sc.speech ?? ""),
        voiceId: String(args.voce ?? "").trim() || (sc.voice_id as string) || sc.studio_projects?.voice_id || null,
        sceneId: sid,
      });
      if (!r.ok) return `Non parte: ${r.error}`;
      return `Voce generata (${r.caratteri} caratteri, voce ${r.voiceId}).\nAudio: ${r.url}\nAbbonamento ElevenLabs: nessun consumo del budget AI.`;
    }

    case "studio_genera_libera": {
      // Stesse regole della rotta /api/studio/libera, dalla porta MCP: il
      // prompt parte nudo, la spesa è prenotata sul tetto prima di partire, e
      // un lotto da quattro si ferma al primo rifiuto invece di sbatterci
      // quattro volte.
      const prompt = String(args.prompt ?? "").trim();
      if (!prompt) return "Errore: prompt obbligatorio — qui il prompt è tutto.";
      const FORMATI = new Set(["9:16", "1:1", "16:9", "3:4", "4:3"]);
      const formato = FORMATI.has(String(args.formato)) ? String(args.formato) : "1:1";
      const quante = Math.min(Math.max(Number(args.quante) || 1, 1), 4);
      const riferimenti = (Array.isArray(args.riferimenti) ? args.riferimenti : [])
        .map(String).filter((u) => u.startsWith("http")).slice(0, 8);
      const modello = String(args.modello ?? "").trim() || null;

      const m = await risolviModello({ kind: "image", richiesto: modello });
      const cap = await capienzaFornitore({ kind: "image", model: m.ok ? m.modello.model_id : null, chieste: quante });
      if (!cap.parte) return `Non parte: ${cap.avviso ?? "il conto del fornitore è a secco."}`;

      const righe: string[] = [];
      let stima = 0;
      for (let i = 0; i < quante; i++) {
        const r = await avviaImmagine({
          prompt, aspectRatio: formato, riferimenti,
          projectId: null, sceneId: null, avatarId: null, op: "freeform", modello,
        });
        if (!r.ok) { righe.push(`Fermato alla ${i + 1}ª: ${r.error}`); break; }
        stima += r.stima ?? 0;
        righe.push(`Avviata con ${r.modello} (${r.provider}) — job ${r.job_id} (task ${r.external_id}) · prenotati ${eur(r.stima)} · residuo ${eur(r.residuo)}`);
      }
      const avviate = righe.filter((x) => x.startsWith("Avviata")).length;
      return [
        `${avviate}/${quante} generazioni avviate · formato ${formato} · prenotato ${eur(stima)}`,
        riferimenti.length ? `Allegati ${riferimenti.length} riferimenti.` : "Nessun riferimento allegato.",
        cap.avviso ? `Avviso: ${cap.avviso}` : "",
        ...righe,
        avviate ? "Leggi i risultati fra un minuto con studio_libreria." : "",
      ].filter(Boolean).join("\n");
    }

    case "studio_libreria": {
      const agg = await aggiornaJobInCorso(15);
      const quante = Math.min(Math.max(Number(args.quante) || 20, 1), 80);
      const [a, j] = await Promise.all([
        sb.from("studio_assets").select("id, kind, url, prompt, model, created_at")
          .eq("brand", BRAND).is("project_id", null).is("avatar_id", null).eq("kind", "image")
          .order("id", { ascending: false }).limit(quante),
        sb.from("studio_jobs").select("id, status, error, cost_estimate, created_at, input")
          .eq("brand", BRAND).is("project_id", null).in("status", ["queued", "running", "error"])
          .order("id", { ascending: false }).limit(20),
      ]);
      const assets = (a.data as Record<string, unknown>[]) ?? [];
      const jobs = ((j.data as Record<string, unknown>[]) ?? [])
        .filter((r) => String((r.input as { op?: string } | null)?.op ?? "") === "freeform");
      return [
        agg.aggiornati ? `(appena aggiornati ${agg.aggiornati} job: ${agg.completati} completati, ${agg.falliti} falliti)` : "",
        `IN VOLO O FALLITI: ${jobs.length}`,
        ...jobs.map((r) => `  job ${r.id} [${r.status}]${r.error ? ` — ${r.error}` : ""}`),
        ``,
        `IMMAGINI (${assets.length})`,
        ...assets.map((r) => `  #${r.id} · ${r.model ?? "?"} · ${String(r.created_at).slice(0, 16)}\n     ${r.url}\n     "${String(r.prompt ?? "").slice(0, 120)}"`),
      ].filter(Boolean).join("\n");
    }

    case "studio_stato": {
      // Aggiorno prima i job in corso: così lo stato che restituisco è vero.
      const agg = await aggiornaJobInCorso(15);
      const pid = Number(args.progetto_id);

      if (!pid) {
        const { data } = await sb.from("studio_projects").select("id, name, angle, status, created_at").eq("brand", BRAND).order("id", { ascending: false }).limit(20);
        const rows = (data as Record<string, unknown>[]) ?? [];
        // La build che sta rispondendo, in testa all'elenco.
        //
        // Serve a una domanda che si fa ogni volta che si corregge un prompt:
        // «la correzione è già viva?». Senza una risposta gratuita, l'unico
        // modo di saperlo era lanciare una generazione e leggerne il prompt —
        // cioè pagare una clip per interrogare un deploy.
        const testa = `PROGETTI${build() ? ` · build ${build()}` : ""}`;
        if (rows.length === 0) return `${testa}\nNessun progetto. Creane uno con studio_progetto_crea.`;
        return [testa, ...rows.map((r) => `#${r.id} ${r.name} [${r.status}] — ${r.angle ?? "senza angolo"}`)].join("\n");
      }

      const [p, sr, j] = await Promise.all([
        sb.from("studio_projects").select("*").eq("id", pid).eq("brand", BRAND).maybeSingle(),
        sb.from("studio_scenes").select("*").eq("brand", BRAND).eq("project_id", pid).order("idx"),
        sb.from("studio_jobs").select("id, kind, status, progress, error, cost_actual, cost_estimate, scene_id").eq("brand", BRAND).eq("project_id", pid).order("id", { ascending: false }).limit(30),
      ]);
      const prog = p.data as Record<string, unknown> | null;
      if (!prog) return `Progetto ${pid} inesistente.`;
      const scene = (sr.data as Record<string, unknown>[]) ?? [];
      const jobs = (j.data as Record<string, unknown>[]) ?? [];
      const costo = jobs.reduce((x, r) => x + Number(r.cost_actual ?? r.cost_estimate ?? 0), 0);
      const inCorso = jobs.filter((r) => r.status === "running" || r.status === "queued");

      return [
        `PROGETTO #${prog.id} — ${prog.name} [${prog.status}] · stile ${stileById(prog.style as string).nome}`,
        prog.angle ? `Angolo: ${prog.angle}` : "",
        prog.reference_transcript
          ? `TRANSCRIPT DEL RIFERIMENTO (adatta in italiano, non tradurre — speech ITA, regia ENG):\n${String(prog.reference_transcript).slice(0, 1500)}`
          : "",
        ``,
        `SCENE (${scene.length})`,
        ...scene.map((sc) =>
          `  ${sc.idx}. [${sc.beat ?? "—"}] ${sc.status}` +
          `${sc.start_image_url ? " · immagine ✓" : " · immagine —"}` +
          `${sc.video_url ? " · clip ✓" : " · clip —"}` +
          `${sc.error ? ` · errore: ${sc.error}` : ""}` +
          `\n     "${String(sc.speech ?? "").slice(0, 110)}"` +
          `${sc.video_url ? `\n     ${sc.video_url}` : sc.start_image_url ? `\n     ${sc.start_image_url}` : ""}`
        ),
        ``,
        `JOB: ${inCorso.length} in corso · ${jobs.filter((r) => r.status === "done").length} completati · ${jobs.filter((r) => r.status === "error").length} falliti`,
        agg.aggiornati ? `(appena aggiornati ${agg.aggiornati} job: ${agg.completati} completati, ${agg.falliti} falliti)` : "",
        `Costo del progetto finora: ${eur(costo)}`,
        ...jobs.filter((r) => r.status === "error").map((r) => `  job ${r.id} (${r.kind}) fallito: ${r.error}`),
      ].filter(Boolean).join("\n");
    }

    default:
      return `Strumento sconosciuto: ${name}`;
  }
}
