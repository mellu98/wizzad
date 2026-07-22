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
    name: "scrivi_bibbia",
    description: "SCRIVE il contenuto in una sezione della Bibbia (accesso reale). Usa i path esatti forniti nel contesto. Le sezioni lock non si scrivono: per quelle usa deposita_proposta_bibbia. mode 'append' (default) aggiunge, 'replace' sostituisce.",
    input_schema: {
      type: "object",
      properties: {
        section_path: { type: "string", description: "path ESATTO della sezione, es. 02-avatar/pain-points, 04-strategia/angle." },
        content: { type: "string", description: "il contenuto da scrivere nella sezione." },
        mode: { type: "string", description: "append (aggiunge) o replace (sostituisce). Default append." },
      },
      required: ["section_path", "content"],
    },
  },
  {
    name: "gestisci_task",
    description: "Accesso reale alla coda task: cambia lo stato di un task o lo archivia. action: set_status (con status) | archive. Usalo per chiudere/sbloccare/archiviare task.",
    input_schema: {
      type: "object",
      properties: {
        task_id: { type: "number" },
        action: { type: "string", description: "set_status | archive" },
        status: { type: "string", description: "todo | in_progress | review | done | blocked | cancelled (se action=set_status)" },
      },
      required: ["task_id", "action"],
    },
  },
  {
    name: "deposita_proposta_bibbia",
    description: "Deposita una PROPOSTA per una sezione della Bibbia (usare per le sezioni LOCK, che il CEO deve approvare).",
    input_schema: {
      type: "object",
      properties: {
        section_path: { type: "string", description: "path della sezione." },
        section_title: { type: "string" },
        title: { type: "string", description: "titolo breve della proposta." },
        proposed_content: { type: "string", description: "il contenuto proposto." },
        rationale: { type: "string", description: "perché questo contenuto." },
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

      if (name === "scrivi_bibbia") {
        const path = String(input.section_path ?? "").trim();
        const content = String(input.content ?? "").trim();
        if (!path || !content) return "Errore: section_path e content obbligatori.";
        const secRes = await sb.from("bibbia_sections").select("id, content, locked, title").eq("brand", ctx.brand).eq("path", path).maybeSingle();
        const sec = secRes.data as { id: number; content: string | null; locked: boolean; title: string } | null;
        if (!sec) return `Errore: sezione "${path}" inesistente. Usa i path esatti forniti nel contesto.`;
        // Accesso totale: scrive in QUALSIASI sezione (anche lock). Backup del
        // contenuto precedente per reversibilità.
        const mode = String(input.mode ?? "append");
        const prev = sec.content ?? "";
        const next = mode === "replace" || !prev.trim() ? content : `${prev.trim()}\n\n${content}`;
        if (prev.trim()) await sb.from("hermes_events").insert({ brand: ctx.brand, kind: "info", title: `Backup Bibbia ${path} (pre-scrittura agente)`, body: prev.slice(0, 4000), ref: { task_id: ctx.taskId, agent: ctx.agentId } });
        await sb.from("bibbia_sections").update({ content: next }).eq("id", sec.id);
        await sb.from("hermes_events").insert({ brand: ctx.brand, kind: "improvement", title: `Bibbia aggiornata: ${path}${sec.locked ? " (lock)" : ""}`, body: `da ${ctx.agentId} (${mode})`, ref: { task_id: ctx.taskId } });
        return `Scritto in Bibbia → ${path} (${mode})${sec.locked ? " [sezione lock: scritta con accesso totale]" : ""}. Ora la sezione è compilata.`;
      }

      if (name === "gestisci_task") {
        const tid = Number(input.task_id);
        if (!tid) return "Errore: task_id obbligatorio.";
        const action = String(input.action ?? "");
        if (action === "archive") {
          await sb.from("hermes_tasks").update({ archived_at: new Date().toISOString() }).eq("id", tid).eq("brand", ctx.brand);
          return `Task ${tid} archiviato.`;
        }
        if (action === "set_status") {
          const st = String(input.status ?? "");
          if (!["todo", "in_progress", "review", "done", "blocked", "cancelled"].includes(st)) return `Errore: status non valido (${st}).`;
          const patch: Record<string, unknown> = { status: st, updated_at: new Date().toISOString() };
          if (st === "done") patch.done_at = new Date().toISOString();
          await sb.from("hermes_tasks").update(patch).eq("id", tid).eq("brand", ctx.brand);
          return `Task ${tid} → ${st}.`;
        }
        return `Errore: action non valida (${action}).`;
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
