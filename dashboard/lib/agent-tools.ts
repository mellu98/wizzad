import { getServerSupabase } from "@/lib/supabase";
import type { ToolDef } from "@/lib/agents";

type SB = ReturnType<typeof getServerSupabase>;

// Strumenti "azione reale" a disposizione degli agenti durante un task.
// Sicuri: leggi_metriche è read-only; deposita_proposta_bibbia NON scrive nella
// Bibbia, deposita una proposta che il CEO approva.
export const AGENT_TOOLS: ToolDef[] = [
  {
    name: "leggi_metriche",
    description: "Legge un riassunto dei dati di business dal vivo: P&L mensile, incasso COD, freschezza delle fonti. Usalo quando ti servono numeri reali.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "deposita_proposta_bibbia",
    description: "Deposita una PROPOSTA di contenuto per una sezione della Bibbia (in attesa di approvazione del CEO). Non scrive nella Bibbia: la proposta va approvata a mano.",
    input_schema: {
      type: "object",
      properties: {
        section_path: { type: "string", description: "path della sezione, es. 01-product, 02-avatar, 04-strategia, 05-art-direction." },
        section_title: { type: "string", description: "etichetta leggibile della sezione (opzionale)." },
        title: { type: "string", description: "titolo breve della proposta." },
        proposed_content: { type: "string", description: "il contenuto proposto, pronto per la sezione." },
        rationale: { type: "string", description: "perché questo contenuto (fonti, ragionamento)." },
      },
      required: ["section_path", "title", "proposed_content"],
    },
  },
];

const n = (v: number | null | undefined) => Number(v ?? 0);

export function makeToolExecutor(sb: SB, ctx: { brand: string; taskId: number; agentId: string }) {
  return async (name: string, input: Record<string, unknown>): Promise<string> => {
    try {
      if (name === "leggi_metriche") {
        const [monthly, cod, fresh] = await Promise.all([
          sb.from("v_monthly_pnl").select("*").eq("brand", ctx.brand).order("month", { ascending: false }).limit(3),
          sb.from("v_cod_collection_rate").select("*").eq("brand", ctx.brand).maybeSingle(),
          sb.from("v_source_freshness").select("source, is_stale, last_success_at"),
        ]);
        const m = (monthly.data as Record<string, unknown>[] | null) ?? [];
        const c = cod.data as Record<string, unknown> | null;
        const f = (fresh.data as { source: string; is_stale: boolean | null }[] | null) ?? [];
        const mTxt = m.length ? m.map((r) => `${r.month}: ricavi ${n(r.revenue as number)}€, profitto ${n((r.net_profit ?? r.profit) as number)}€`).join(" | ") : "nessun dato P&L";
        const cTxt = c ? `COD collection: ${JSON.stringify(c)}` : "COD n/d";
        const fTxt = f.length ? f.map((x) => `${x.source}:${x.is_stale ? "stantio" : "fresco"}`).join(", ") : "freschezza n/d";
        return `P&L ultimi mesi → ${mTxt}\n${cTxt}\nFonti → ${fTxt}`;
      }

      if (name === "deposita_proposta_bibbia") {
        const path = String(input.section_path ?? "").trim();
        const content = String(input.proposed_content ?? "").trim();
        if (!path || !content) return "Errore: section_path e proposed_content obbligatori.";
        const { data, error } = await sb.from("bibbia_proposals").insert({
          brand: ctx.brand, section_path: path, section_title: String(input.section_title ?? "") || null,
          title: String(input.title ?? "Proposta"), proposed_content: content,
          rationale: String(input.rationale ?? "") || null, source_task_id: ctx.taskId, source_agent: ctx.agentId,
        }).select("id").single();
        if (error) return `Errore nel deposito: ${error.message}`;
        return `Proposta depositata (id ${(data as { id: number }).id}) per la sezione ${path}. In attesa di approvazione del CEO.`;
      }

      return `Strumento sconosciuto: ${name}`;
    } catch (e) {
      return `Errore strumento ${name}: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
}
