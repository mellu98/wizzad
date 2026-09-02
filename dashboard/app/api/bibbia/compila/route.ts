import { NextResponse } from "next/server";
import { chiamaClaude } from "@/lib/claude";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua } from "@/lib/lingue";
import { leggiPagina } from "@/lib/bibbia/leggi-pagina";
import { sezioniDaFonti, sezioniDeep } from "@/lib/bibbia/struttura";
import { assicuraStrutturaBibbia } from "@/lib/bibbia/assicura";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// La Bibbia compilata dalle fonti vere del brand.
//
// Tre tipi di fonte, perché tre pagine diverse dicono cose diverse:
//   - la LANDING del prodotto: offerta, benefici, obiezioni, struttura;
//   - il SITO: chi è il brand, che tono ha, come si posiziona — la landing
//     vende, il sito racconta, e chiedere l'identità a una pagina di vendita
//     produce identità da pagina di vendita;
//   - i COMPETITOR: uno per riga, ognuno con una nota che dice all'AI cosa
//     guardare. Non c'è un tetto a tre: se ne segui otto, se ne analizzano
//     otto — il costo si dichiara prima (è testo, sono millesimi).
//
// La risposta è uno STREAM di eventi, non un silenzio di due minuti seguito
// da un riepilogo: chi guarda vede quale pagina si sta leggendo e quale
// sezione si sta scrivendo, mentre succede. Un'attesa muta sembra un blocco.
//
// Regole ferme, le stesse di ogni scrittura in Bibbia:
//   - niente invenzioni: si scrive SOLO ciò che le pagine sostengono, e una
//     sezione senza materiale resta vuota invece di riempirsi di plausibile;
//   - prima di toccare contenuto esistente si registra un backup;
//   - una sezione bloccata non si scrive: si deposita una proposta.


const PATH_COMPETITOR = "03-competitor/analisi-competitor";
const MAX_FONTI = 14;

type Fonte = { tipo: "landing" | "sito" | "competitor"; url: string; nota?: string };
type Evento = Record<string, unknown>;

const urlValido = (u: string) => /^https?:\/\/[^\s]+$/i.test(u);

/** Scrive una sezione: lock → proposta, altrimenti append col backup. */
async function scriviSezione(opts: {
  brand: string; path: string; titolo: string; contenuto: string; timbro: string; fonte: string;
}): Promise<{ esito: "scritta" | "proposta" | "errore"; nota?: string }> {
  const supabase = getServerSupabase();
  const corpo = `${opts.contenuto}\n\n${opts.timbro}`;

  const sel = await supabase.from("bibbia_sections")
    .select("id, content, locked, title").eq("brand", opts.brand).eq("path", opts.path).is("folder_id", null).maybeSingle();
  const sec = sel.data as { id: number; content: string | null; locked: boolean; title: string } | null;

  if (!sec) {
    // La riga non esiste: brand nato prima del seed (0095) o path nuovo.
    // Si crea, update-o-insert — l'indice unico è su espressione e
    // onConflict non lo aggancia. Dichiararla «senza materiale» era una
    // bugia: il materiale c'era, mancava la riga.
    const nuovo = await supabase.from("bibbia_sections").insert({
      brand: opts.brand, section_group: opts.path.split("/")[0], path: opts.path,
      title: opts.titolo, locked: false, content: corpo,
    }).select("id").maybeSingle();
    return nuovo.data ? { esito: "scritta" } : { esito: "errore", nota: nuovo.error?.message };
  }

  if (sec.locked) {
    await supabase.from("bibbia_proposals").insert({
      brand: opts.brand, section_path: opts.path, section_title: sec.title,
      title: "Compilazione dalle fonti del brand", proposed_content: corpo,
      rationale: `Estratto automaticamente da ${opts.fonte}: la sezione è bloccata e richiede approvazione.`,
      source_agent: "bibbia-landing",
    });
    return { esito: "proposta" };
  }

  const prev = (sec.content ?? "").trim();
  if (prev) {
    // Il backup prima di toccare: la Bibbia non perde mai un pezzo in silenzio.
    await supabase.from("hermes_events").insert({
      brand: opts.brand, kind: "info",
      title: `Backup Bibbia ${opts.path} (pre-compilazione dalle fonti)`, body: prev.slice(0, 4000),
    });
  }
  const w = await supabase.from("bibbia_sections")
    .update({ content: prev ? `${prev}\n\n${corpo}` : corpo })
    .eq("id", sec.id).eq("brand", opts.brand);
  if (w.error) return { esito: "errore", nota: w.error.message };
  // Rilettura: una scrittura non verificata non è una scrittura.
  const v = await supabase.from("bibbia_sections").select("id").eq("id", sec.id).eq("brand", opts.brand).maybeSingle();
  return v.data ? { esito: "scritta" } : { esito: "errore", nota: "rilettura fallita" };
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { url?: string; fonti?: Fonte[]; azione?: "fonti" | "avatar_deep" };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // `url` singolo resta accettato: è la forma vecchia, e una rotta che rompe
  // i suoi chiamanti al primo cambio di forma non è un miglioramento.
  const grezze: Fonte[] = body.fonti?.length
    ? body.fonti
    : body.url ? [{ tipo: "landing", url: String(body.url) }] : [];

  const fonti = grezze
    .map((f) => ({
      tipo: (["landing", "sito", "competitor"].includes(f.tipo) ? f.tipo : "landing") as Fonte["tipo"],
      url: String(f.url ?? "").trim(),
      nota: String(f.nota ?? "").trim().slice(0, 300) || undefined,
    }))
    .filter((f) => urlValido(f.url))
    .slice(0, MAX_FONTI);

  // La ricerca profonda può partire senza link: parte da quello che il brand
  // ha già scritto. Compilare dalle fonti, invece, senza fonti non è niente.
  if (fonti.length === 0 && body.azione !== "avatar_deep") {
    return NextResponse.json({ ok: false, error: "Serve almeno un URL completo (https://…)" }, { status: 400 });
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";
  const LING = lingua(await linguaBrand(BRAND));

  const accTipo = await getServerSupabase().from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const TIPO = (accTipo.data as { tipo_attivita: string | null } | null)?.tipo_attivita ?? null;
  const rigaTipo = istruzioneTipo(TIPO);

  // Le sezioni sono quelle del SUO tipo di business: un infobusiness non ha
  // «contenuto della confezione», un e-commerce non ha «moduli del corso».
  // Le righe mancanti nascono adesso: la struttura segue la risposta.
  await assicuraStrutturaBibbia(BRAND, TIPO);
  const SEZIONI = sezioniDaFonti(TIPO);
  const DEEP = sezioniDeep(TIPO);

  const proprie = fonti.filter((f) => f.tipo !== "competitor");
  const competitor = fonti.filter((f) => f.tipo === "competitor");
  const timbro = `— ${new Date().toLocaleDateString("it-IT")} · compilato da Jarvis`;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const manda = (e: Evento) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { /* stream chiuso dal client */ }
      };

      // Il piano, subito: chi guarda deve sapere cosa verrà toccato PRIMA che
      // succeda — è la differenza fra un progresso e una barra che gira.
      const deep = body.azione === "avatar_deep";
      manda({
        fase: "piano",
        sezioni: deep
          ? DEEP.map((s) => ({ path: s.path, titolo: s.titolo }))
          : proprie.length ? SEZIONI.map((s) => ({ path: s.path, titolo: s.titolo })) : [],
        competitor: deep ? [] : competitor.map((c) => c.url),
        path_competitor: PATH_COMPETITOR,
        deep,
      });

      let scritte = 0, proposte = 0, vuote = 0, tokens = 0;

      try {
        // ── 0. La ricerca profonda sull'avatar ─────────────────────────────
        //
        // Non è «compila di più»: è un lavoro diverso. Parte da ciò che il
        // brand ha già scritto (Bibbia + pagine indicate) e va a cercare come
        // parla davvero chi compra — recensioni, forum, community. Il web è
        // acceso di proposito: le PAROLE del cliente non stanno nella landing
        // del brand, che è scritta da chi vende.
        if (deep) {
          const pezzi: string[] = [];
          for (const f of proprie) {
            manda({ fase: "leggo", url: f.url, tipo: f.tipo });
            const l = await leggiPagina(f.url);
            manda({ fase: "letta", url: f.url, ok: l.ok, caratteri: l.ok ? l.caratteri : undefined, error: l.ok ? undefined : l.error });
            if (l.ok) pezzi.push(`### ${f.tipo.toUpperCase()} — ${f.url}\n${l.testo}`);
          }
          const bib = await getServerSupabase().from("bibbia_sections")
            .select("path, content").eq("brand", BRAND).is("folder_id", null);
          const contesto = (((bib.data as { path: string; content: string | null }[]) ?? [])
            .filter((s) => /^0[0123]-/.test(s.path) && (s.content ?? "").trim())
            .map((s) => `## ${s.path}\n${(s.content ?? "").slice(0, 900)}`)
            .join("\n\n")).slice(0, 9000);

          if (!contesto && pezzi.length === 0) {
            manda({ fase: "errore", error: "Per la ricerca profonda serve qualcosa da cui partire: compila prima dalle fonti, o aggiungi almeno un link." });
          } else {
            manda({ fase: "penso", quante: pezzi.length, web: true });
            const tool = {
              name: "avatar",
              description: "La ricerca profonda su chi compra. Ometti ogni campo per cui non hai trovato materiale REALE: un campo omesso è giusto, un campo inventato manda a sbattere il copy.",
              input_schema: {
                type: "object",
                properties: Object.fromEntries(DEEP.map((s) => [s.chiave, { type: "string", description: s.descrizione }])),
                required: [],
              },
            };
            let out: Record<string, string> = {};
            let usatoWeb = false;
            try {
              const j = await chiamaClaude<{ content?: { type: string; name?: string; input?: Record<string, string> }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } }>({
                fonte: "bibbia-avatar-deep", ref: BRAND, apiKey, uscita: { pubblico: LING.id },
                body: {
                  model, max_tokens: 6000,
                  tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 5 }, tool],
                  system:
                    `Fai la ricerca su CHI COMPRA per la Bibbia di un brand. Non descrivi il prodotto: descrivi la persona.\n` +
                    (rigaTipo ? `${rigaTipo}\n` : "") +
                    `Usa web_search per trovare come parla davvero questo cliente: recensioni, forum, thread, commenti, domande ricorrenti. Cerca le SUE parole, non quelle di chi vende.\n` +
                    `Regole assolute: 1) niente inventato — se non trovi materiale su un campo, OMETTILO; 2) le citazioni sono testuali e vanno virgolettate; 3) scrivi in ${LING.nome} (${LING.id}); 4) concreto e girabile: scene, frasi, eventi — mai aggettivi generici come «attento alla qualità»; 5) quando riporti qualcosa che viene dal web, dì da dove.\n` +
                    `Quando hai finito la ricerca chiama lo strumento "avatar" con i campi che hai potuto riempire.`,
                  messages: [{
                    role: "user", content:
                      (contesto ? `QUELLO CHE SAPPIAMO GIÀ (dalla Bibbia):\n${contesto}\n\n` : "") +
                      (pezzi.length ? `LE PAGINE DEL BRAND:\n${pezzi.join("\n\n").slice(0, 20_000)}\n\n` : "") +
                      `Fai la ricerca e compila i campi che riesci a sostenere.`,
                  }],
                },
              });
              if (j.error) throw new Error(j.error.message ?? "Errore API Claude");
              usatoWeb = (j.content ?? []).some((b) => ["web_search_tool_result", "server_tool_use"].includes(b.type));
              const uso = (j.content ?? []).find((c) => c.type === "tool_use" && c.name === "avatar");
              out = (uso?.input as Record<string, string>) ?? {};
              tokens += (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0);
            } catch (e) {
              manda({ fase: "errore", error: `Ricerca fallita: ${e instanceof Error ? e.message : String(e)}` });
            }

            for (const s of DEEP) {
              const contenuto = String(out[s.chiave] ?? "").trim();
              if (!contenuto) { vuote++; manda({ fase: "sezione", path: s.path, esito: "vuota" }); continue; }
              manda({ fase: "scrivo", path: s.path, titolo: s.titolo });
              const r = await scriviSezione({
                brand: BRAND, path: s.path, titolo: s.titolo, contenuto,
                timbro: `${timbro} · ricerca profonda${usatoWeb ? " (con ricerca web)" : " (dalle fonti del brand)"}`,
                fonte: "ricerca profonda avatar",
              });
              if (r.esito === "scritta") scritte++; else if (r.esito === "proposta") proposte++; else vuote++;
              manda({ fase: "sezione", path: s.path, esito: r.esito, caratteri: contenuto.length, nota: r.nota });
            }
          }
          manda({ fase: "fine", scritte, proposte, vuote, tokens });
          return; // il `finally` chiude lo stream: chiuderlo qui lo chiuderebbe due volte
        }

        // ── 1. Le pagine proprie: una lettura per fonte, una chiamata sola ──
        if (proprie.length) {
          const pezzi: string[] = [];
          for (const f of proprie) {
            manda({ fase: "leggo", url: f.url, tipo: f.tipo });
            const l = await leggiPagina(f.url);
            if (!l.ok) { manda({ fase: "letta", url: f.url, ok: false, error: l.error }); continue; }
            manda({ fase: "letta", url: f.url, ok: true, caratteri: l.caratteri });
            pezzi.push(`### FONTE ${f.tipo.toUpperCase()} — ${f.url}${f.nota ? `\n(indicazione: ${f.nota})` : ""}\n${l.testo}`);
          }

          if (pezzi.length === 0) {
            manda({ fase: "errore", error: "Nessuna pagina leggibile fra quelle indicate: la Bibbia non si compila da un guscio vuoto." });
          } else {
            manda({ fase: "penso", quante: pezzi.length });
            const tool = {
              name: "bibbia",
              description: "Le sezioni della Bibbia del brand compilate DAL TESTO DELLE PAGINE. Ometti ogni campo per cui le pagine non danno materiale sufficiente: un campo omesso è giusto, un campo inventato è un danno.",
              input_schema: {
                type: "object",
                properties: Object.fromEntries(SEZIONI.map((s) => [s.chiave, { type: "string", description: s.descrizione }])),
                required: [],
              },
            };
            let out: Record<string, string> = {};
            try {
              const j = await chiamaClaude<{ content?: { type: string; name?: string; input?: Record<string, string> }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } }>({
                fonte: "bibbia-landing", ref: proprie[0].url, apiKey, uscita: { pubblico: LING.id },
                body: {
                  model, max_tokens: 4000,
                  tools: [tool], tool_choice: { type: "tool", name: "bibbia" },
                  system:
                    `Sei il compilatore della Bibbia di un brand. Ricevi il testo delle pagine vere del brand e lo scomponi nelle sezioni della Bibbia.\n` +
                    (rigaTipo ? `${rigaTipo}\n` : "") +
                    `Le fonti sono etichettate: una pagina LANDING vende (offerta, benefici, obiezioni), una pagina SITO racconta chi è il brand (identità, tono, posizionamento). Usa ognuna per ciò che sa davvero.\n` +
                    `Regole assolute: 1) scrivi SOLO ciò che il testo sostiene — niente inventato, niente "plausibile"; 2) se una sezione non ha materiale, OMETTI il campo; 3) scrivi in ${LING.nome} (${LING.id}); 4) testo asciutto e operativo, elenchi puntati dove aiutano; 5) mai claim medici che le pagine non fanno.`,
                  messages: [{ role: "user", content: pezzi.join("\n\n").slice(0, 40_000) }],
                },
              });
              if (j.error) throw new Error(j.error.message ?? "Errore API Claude");
              const uso = j.content?.find((c) => c.type === "tool_use" && c.name === "bibbia");
              out = (uso?.input as Record<string, string>) ?? {};
              tokens += (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0);
            } catch (e) {
              manda({ fase: "errore", error: `Chiamata AI fallita: ${e instanceof Error ? e.message : String(e)}` });
            }

            // ── 2. Scrittura sezione per sezione, annunciata ────────────────
            const fonteTesto = proprie.map((f) => f.url).join(", ");
            for (const s of SEZIONI) {
              const contenuto = String(out[s.chiave] ?? "").trim();
              if (!contenuto) { vuote++; manda({ fase: "sezione", path: s.path, esito: "vuota" }); continue; }
              manda({ fase: "scrivo", path: s.path, titolo: s.titolo });
              const r = await scriviSezione({ brand: BRAND, path: s.path, titolo: s.titolo, contenuto, timbro: `${timbro} · da ${fonteTesto}`, fonte: fonteTesto });
              if (r.esito === "scritta") scritte++; else if (r.esito === "proposta") proposte++; else vuote++;
              manda({ fase: "sezione", path: s.path, esito: r.esito, caratteri: contenuto.length, nota: r.nota });
            }
          }
        }

        // ── 3. I competitor: uno alla volta, ognuno col suo esito ───────────
        for (const c of competitor) {
          manda({ fase: "leggo", url: c.url, tipo: "competitor" });
          const l = await leggiPagina(c.url, 12_000);
          if (!l.ok) { manda({ fase: "competitor", url: c.url, esito: "errore", nota: l.error }); continue; }
          manda({ fase: "letta", url: c.url, ok: true, caratteri: l.caratteri });
          manda({ fase: "scrivo", path: PATH_COMPETITOR, titolo: c.url });

          let analisi = "";
          try {
            const j = await chiamaClaude<{ content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } }>({
              fonte: "bibbia-competitor", ref: c.url, apiKey, uscita: { pubblico: LING.id },
              body: {
                model, max_tokens: 1200,
                system:
                  `Analizzi il sito di un CONCORRENTE per la Bibbia del brand.\n` +
                  (rigaTipo ? `${rigaTipo}\n` : "") +
                  `Scrivi in ${LING.nome} (${LING.id}) un blocco breve e operativo con: cosa vende e a chi, la promessa principale, il meccanismo che dichiara, la fascia di prezzo se la mostra, le leve che usa (garanzie, prove, urgenza), e in una riga dove è FORTE e dove lascia un varco.\n` +
                  `Regole assolute: solo ciò che la pagina sostiene — niente numeri, premi o recensioni inventati; se un dato non c'è, scrivi che non è dichiarato. Nessun giudizio gratuito: serve materiale per decidere, non tifo.`,
                messages: [{
                  role: "user", content:
                    `CONCORRENTE: ${c.url}\n` +
                    (c.nota ? `COSA GUARDARE (indicazione del CEO): ${c.nota}\n` : "") +
                    `\nTESTO DELLA PAGINA:\n${l.testo}`,
                }],
              },
            });
            if (j.error) throw new Error(j.error.message ?? "Errore API Claude");
            analisi = (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
            tokens += (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0);
          } catch (e) {
            manda({ fase: "competitor", url: c.url, esito: "errore", nota: e instanceof Error ? e.message : String(e) });
            continue;
          }
          if (!analisi) { manda({ fase: "competitor", url: c.url, esito: "vuota" }); vuote++; continue; }

          const r = await scriviSezione({
            brand: BRAND, path: PATH_COMPETITOR, titolo: "Analisi competitor",
            contenuto: `### ${new URL(c.url).hostname.replace(/^www\./, "")}\n${c.nota ? `_Cercavo: ${c.nota}_\n\n` : ""}${analisi}`,
            timbro: `${timbro} · da ${c.url}`, fonte: c.url,
          });
          if (r.esito === "scritta") scritte++; else if (r.esito === "proposta") proposte++; else vuote++;
          manda({ fase: "competitor", url: c.url, esito: r.esito, nota: r.nota });
        }

        manda({ fase: "fine", scritte, proposte, vuote, tokens });
      } catch (e) {
        manda({ fase: "errore", error: e instanceof Error ? e.message : String(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Vercel bufferizza le risposte a meno che non glielo si dica: senza
      // questo, lo streaming arriverebbe tutto insieme alla fine — cioè non
      // sarebbe streaming.
      "X-Accel-Buffering": "no",
    },
  });
}
