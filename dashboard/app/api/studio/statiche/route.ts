import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { LINGUE } from "@/lib/lingue";
import { linguaBrand } from "@/lib/lingua-attiva";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { stimaCosto } from "@/lib/studio/providers";
import { leggiBudget } from "@/lib/studio/budget";
import {
  leggiRiferimento, scriviCopy, componiPrompt, chiaveClaude, contestoMarca, proponiAngoli,
  avviaImmagine, type Struttura, type Copy,
} from "@/lib/studio/statiche";
import { strutturaGiaLetta, ricordaStruttura } from "@/lib/studio/brandtracker";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Il lotto di statiche.
//
// Un lotto non parte e finisce dentro una richiesta HTTP: trenta immagini sono
// minuti, e una connessione che cade a metà lascerebbe righe senza padrone.
// Perciò `crea` scrive TUTTE le righe in stato «attesa» e torna subito, e
// `avanza` ne lavora poche per volta — chiamata dalla pagina, come il polling
// dei job.
//
// Il vantaggio non è tecnico: un lotto interrotto si vede per quello che è —
// quante fatte, quante no, e perché — invece di sparire.

/** Quante immagini si avviano per ogni giro di `avanza`. */
const PASSO = 3;

type Riga = {
  id: number; batch_id: number; ref_url: string; ref_asset_id: number | null;
  lingua: string; variante: number; angolo: string | null; struttura: Struttura | null; copy: Copy | null;
  job_id: number | null; asset_id: number | null; stato: string; errore: string | null;
};

type Lotto = {
  id: number; brand: string; nome: string; stile: string | null; modello: string | null;
  avatar_id: number | null; formato: string; angolo: string | null; brief: string | null;
  lingue: string[]; varianti: number; stato: string; stima_eur: number | null;
  angoli: { nome: string; leva: string }[] | null;
  prodotto: boolean;
};

async function lotto(id: number, brand: string): Promise<Lotto | null> {
  const { data } = await getServerSupabase()
    .from("studio_static_batches").select("*").eq("id", id).eq("brand", brand).maybeSingle();
  return data as Lotto | null;
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const io = await utenteCorrente();
  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");

  try {
    // ── Quanto costa, prima di decidere ─────────────────────────────────────
    if (azione === "stima") {
      const n = Math.max(0, Number(body.quante) || 0);
      const unitario = await stimaCosto("image", (body.modello as string) ?? null);
      const b = await leggiBudget();
      const totale = Number((unitario * n).toFixed(2));
      return NextResponse.json({
        ok: true, quante: n, unitario, totale,
        residuo: b.residuo, capiente: totale <= b.residuo,
        // Il tetto è giornaliero: un lotto che non ci sta oggi non è un lotto
        // impossibile, è un lotto da spezzare o da rimandare a domani.
        quante_ci_stanno: unitario > 0 ? Math.floor(b.residuo / unitario) : n,
      });
    }

    // ── Creare il lotto: le righe esistono prima delle immagini ─────────────
    if (azione === "crea") {
      const nome = String(body.nome ?? "").trim();
      const rif = (Array.isArray(body.riferimenti) ? body.riferimenti : []) as { asset_id?: number; url?: string }[];
      const lingue = (Array.isArray(body.lingue) ? body.lingue : []) as string[];
      const valide = lingue.filter((l) => LINGUE.some((x) => x.id === l));
      const varianti = Math.min(Math.max(Number(body.varianti) || 1, 1), 4);
      // Quanti ANGOLI diversi testare. Zero (o 1) significa «uno solo, il mio»:
      // il comportamento di prima. Da 2 in su li propone l'AI dalla Bibbia, e
      // ogni immagine del lotto attacca da una leva diversa — è la differenza
      // fra un test e venti copie.
      const quantiAngoli = Math.min(Math.max(Number(body.angoli) || 1, 1), 12);

      if (!nome) return NextResponse.json({ ok: false, error: "Dai un nome al lotto" }, { status: 400 });
      const sorgenti = rif.map((r) => ({ asset_id: Number(r.asset_id) || null, url: String(r.url ?? "").trim() })).filter((r) => r.url);
      if (!sorgenti.length) return NextResponse.json({ ok: false, error: "Scegli almeno un'ad di riferimento" }, { status: 400 });
      if (!valide.length) valide.push(await linguaBrand(BRAND));

      // Gli angoli si propongono PRIMA di creare le righe: se l'AI non riesce a
      // trovarne quanti ne servono, si lavora con quelli veri invece di
      // gonfiare il conto con sfumature della stessa cosa.
      let angoli: { nome: string; leva: string }[] = [];
      if (quantiAngoli > 1) {
        const k = await chiaveClaude();
        if (!k.ok) return NextResponse.json({ ok: false, error: k.error }, { status: 400 });
        const ctx = await contestoMarca(BRAND);
        const acc = await supabase.from("accounts").select("name").eq("brand", BRAND).maybeSingle();
        const pa = await proponiAngoli({
          apiKey: k.apiKey, model: k.model, quanti: quantiAngoli,
          marca: (acc.data as { name: string } | null)?.name ?? BRAND,
          contesto: ctx, linguaId: valide[0] ?? "it",
          base: (body.angolo as string)?.trim() || undefined,
        });
        if (!pa.ok) return NextResponse.json({ ok: false, error: `Angoli non trovati: ${pa.error}. Compila la Bibbia (avatar, pain points, angle) o scrivi tu l'angolo.` }, { status: 400 });
        angoli = pa.angoli;
      }
      const perAngolo = angoli.length || 1;
      const quante = sorgenti.length * valide.length * varianti * perAngolo;
      const unitario = await stimaCosto("image", (body.modello as string) ?? null);
      const stima = Number((unitario * quante).toFixed(2));

      const { data: creato, error } = await supabase.from("studio_static_batches").insert({
        brand: BRAND, nome: nome.slice(0, 160),
        stile: (body.stile as string) || null,
        modello: (body.modello as string) || null,
        avatar_id: Number(body.avatar_id) || null,
        formato: ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "4:5",
        angolo: (body.angolo as string)?.trim() || null,
        brief: (body.brief as string)?.trim() || null,
        // Se il prodotto va in mano decide l'immagine: sta sul lotto, non
        // nello stato del browser, o riprenderlo domani cambierebbe le regole
        // a metà blocco.
        prodotto: body.prodotto !== false,
        lingue: valide, varianti, stato: "in_corso", stima_eur: stima,
        angoli: angoli.length ? angoli : null,
      }).select("id").single();
      if (error) throw error;
      const bid = (creato as { id: number }).id;

      // La lettura cara si paga una volta per IMMAGINE, non una volta per
      // funzione: se quest'ad è già stata studiata nel Brandtracker, la sua
      // struttura arriva da lì e il lotto salta la sola chiamata che guarda
      // l'immagine. Con cinque riferimenti già studiati sono cinque letture
      // risparmiate su un lotto solo.
      const gia = new Map<string, Struttura | null>();
      for (const s of sorgenti) gia.set(s.url, await strutturaGiaLetta(BRAND, s.url));

      const righe: Record<string, unknown>[] = [];
      const leve = angoli.length ? angoli.map((a) => `${a.nome}: ${a.leva}`) : [(body.angolo as string)?.trim() || ""];
      for (const s of sorgenti) {
        for (const l of valide) {
          for (const ang of leve) {
            for (let v = 1; v <= varianti; v += 1) {
              righe.push({
                batch_id: bid, brand: BRAND, ref_asset_id: s.asset_id, ref_url: s.url,
                lingua: l, variante: v, angolo: ang || null,
                struttura: gia.get(s.url) ?? null,
              });
            }
          }
        }
      }
      // audit-tenant: ok — ogni riga di `righe` porta `brand: BRAND` (push qui sopra).
      const { error: e2 } = await supabase.from("studio_static_items").insert(righe);
      if (e2) throw e2;

      await registra({
        brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
        azione: "statiche_lotto", oggetto: nome,
        dettaglio: { lotto: bid, riferimenti: sorgenti.length, lingue: valide, varianti, quante, stima_eur: stima },
        ip: ipDi(req),
      });

      return NextResponse.json({ ok: true, id: bid, quante, stima });
    }

    // ── Avanzare: poche per volta, e sempre ripartibile ─────────────────────
    if (azione === "avanza") {
      const bid = Number(body.id);
      const L = await lotto(bid, BRAND);
      if (!L) return NextResponse.json({ ok: false, error: "Lotto inesistente" }, { status: 404 });

      // 1) Chiudere quelle in corso: il job ha già creato l'asset, qui si
      //    aggancia. Senza, un lotto finito resterebbe «in corso» per sempre.
      const { data: corso } = await supabase.from("studio_static_items")
        .select("id, job_id").eq("brand", BRAND).eq("batch_id", bid).eq("stato", "in_corso").not("job_id", "is", null);
      for (const it of ((corso as { id: number; job_id: number }[]) ?? [])) {
        const { data: j } = await supabase.from("studio_jobs")
          .select("id, status, error").eq("id", it.job_id).maybeSingle();
        const job = j as { status: string; error: string | null } | null;
        if (!job || job.status === "queued" || job.status === "running") continue;
        if (job.status === "done") {
          const { data: a } = await supabase.from("studio_assets")
            .select("id").eq("brand", BRAND).contains("meta", { job_id: it.job_id }).maybeSingle();
          await supabase.from("studio_static_items").update({
            stato: "fatta", asset_id: (a as { id: number } | null)?.id ?? null, finito_il: new Date().toISOString(),
          }).eq("id", it.id);
        } else {
          await supabase.from("studio_static_items").update({
            stato: "errore", errore: job.error ?? "generazione fallita", finito_il: new Date().toISOString(),
          }).eq("id", it.id);
        }
      }

      // 2) Avviarne altre.
      const { data: attesa } = await supabase.from("studio_static_items")
        .select("*").eq("brand", BRAND).eq("batch_id", bid).eq("stato", "attesa").order("id").limit(PASSO);
      const daFare = (attesa as Riga[]) ?? [];

      if (daFare.length) {
        const k = await chiaveClaude();
        if (!k.ok) return NextResponse.json({ ok: false, error: k.error }, { status: 400 });

        const [contesto, avatarRes, accTipo] = await Promise.all([
          contestoMarca(BRAND),
          L.avatar_id
            ? supabase.from("studio_avatars").select("name, description, reference_urls")
                .eq("id", L.avatar_id).eq("brand", BRAND).maybeSingle()
            : Promise.resolve({ data: null }),
          supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle(),
        ]);
        // Che cosa è il brand: entra nel copy di ogni statica del lotto.
        const rigaTipo = istruzioneTipo((accTipo.data as { tipo_attivita: string | null } | null)?.tipo_attivita);
        const avatar = avatarRes.data as { name: string; description: string | null; reference_urls: string[] } | null;
        if (L.avatar_id && !(avatar?.reference_urls ?? []).length) {
          return NextResponse.json({
            ok: false,
            error: "L'avatar scelto non ha foto di riferimento: senza, il volto cambia a ogni immagine del lotto.",
          }, { status: 400 });
        }

        for (const it of daFare) {
          try {
            // La lettura si paga una volta per riferimento: com'è composta
            // un'ad non dipende dalla lingua in cui la rifaremo.
            let struttura = it.struttura;
            if (!struttura) {
              const { data: gia } = await supabase.from("studio_static_items")
                .select("struttura").eq("brand", BRAND).eq("batch_id", bid).eq("ref_url", it.ref_url)
                .not("struttura", "is", null).limit(1).maybeSingle();
              struttura = (gia as { struttura: Struttura } | null)?.struttura ?? null;
            }
            if (!struttura) {
              const letto = await leggiRiferimento(it.ref_url, k.apiKey);
              if (!letto.ok) throw new Error(`lettura del riferimento: ${letto.error}`);
              struttura = letto.struttura;
            }

            const scritto = await scriviCopy({
              apiKey: k.apiKey, model: k.model, struttura, linguaId: it.lingua,
              marca: L.nome, brief: L.brief ?? "",
              // L'angolo della RIGA vince su quello del lotto: è ciò che rende
              // diverse fra loro le immagini di un blocco.
              angolo: (it.angolo ?? L.angolo ?? ""), contesto,
              tipo: rigaTipo,
            });
            if (!scritto.ok) throw new Error(`copy: ${scritto.error}`);

            const { prompt, riferimenti } = await componiPrompt({
              struttura, copy: scritto.copy, linguaId: it.lingua,
              stileId: L.stile, brand: BRAND, avatar,
              conProdotto: L.prodotto !== false, refUrl: it.ref_url,
            });

            const r = await avviaImmagine({
              prompt, aspectRatio: L.formato, riferimenti,
              projectId: null, avatarId: L.avatar_id, ancora: false,
              stile: L.stile, parentId: it.ref_asset_id, op: "statica",
              modello: L.modello,
            });
            if (!r.ok) throw new Error(r.error);

            await supabase.from("studio_static_items").update({
              struttura, copy: scritto.copy, prompt, job_id: r.job_id, stato: "in_corso",
            }).eq("id", it.id);
          } catch (e) {
            // L'errore vero sulla riga: un lotto con tre buchi deve dire quali
            // e perché, non fermarsi al primo.
            await supabase.from("studio_static_items").update({
              stato: "errore", errore: (e as Error).message.slice(0, 500), finito_il: new Date().toISOString(),
            }).eq("id", it.id);
          }
        }
      }

      // 3) Il conto aggiornato.
      const { data: tutte } = await supabase.from("studio_static_items")
        .select("stato").eq("brand", BRAND).eq("batch_id", bid);
      const stati = ((tutte as { stato: string }[]) ?? []).reduce<Record<string, number>>((a, r) => {
        a[r.stato] = (a[r.stato] ?? 0) + 1; return a;
      }, {});
      const finito = !(stati.attesa || stati.in_corso);
      if (finito && L.stato !== "finito") {
        await supabase.from("studio_static_batches")
          .update({ stato: "finito", finito_il: new Date().toISOString() }).eq("id", bid);
      }
      return NextResponse.json({ ok: true, stati, finito });
    }

    // ── Eliminare ───────────────────────────────────────────────────────────
    // ── La revisione: tenuta o scartata ───────────────────────────────
    //
    // Un lotto da trenta immagini senza decisione è trenta immagini che
    // restano lì. Decidere è ciò che rende il bulk usabile: si tiene, si
    // scarta, si rigenera SOLO quello che è stato scartato — e si consegna
    // solo quello che è stato tenuto.
    // ── Cosa ci ha capito: la struttura di UN riferimento ────────────────
    //
    // È lo stesso gesto della prova pilota, applicato al lotto: prima di
    // pagare venti immagini si guarda se il sistema ha letto l'ad di partenza
    // per quello che è. La lettura è la chiamata cara — l'unica che guarda
    // l'immagine — quindi si riusa quella già fatta: dal Brandtracker se l'ad
    // è tracciata, dall'asset se è in libreria.
    if (azione === "struttura") {
      const url = String(body.url ?? "").trim();
      if (!url) return NextResponse.json({ ok: false, error: "Serve l'immagine" }, { status: 400 });

      const gia = await strutturaGiaLetta(BRAND, url);
      if (gia) return NextResponse.json({ ok: true, struttura: gia, riusata: true });

      const k = await chiaveClaude();
      if (!k.ok) return NextResponse.json({ ok: false, error: k.error }, { status: 400 });
      const letto = await leggiRiferimento(url, k.apiKey);
      if (!letto.ok) return NextResponse.json({ ok: false, error: letto.error }, { status: 400 });
      // Si ricorda dove l'immagine vive: il lotto che parte dopo non la ripaga.
      await ricordaStruttura(BRAND, url, letto.struttura).catch(() => null);
      return NextResponse.json({ ok: true, struttura: letto.struttura, riusata: false });
    }

    if (azione === "giudica") {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean);
      const esito = body.esito === "tenuta" ? "tenuta" : body.esito === "scartata" ? "scartata" : null;
      if (ids.length === 0) return NextResponse.json({ ok: false, error: "Nessuna immagine da giudicare" }, { status: 400 });
      const { error } = await supabase.from("studio_static_items")
        .update({ esito, nota: (body.nota as string)?.trim() || null })
        .in("id", ids).eq("brand", BRAND);
      if (error) throw error;
      // Rilettura: la decisione dichiarata dev'essere quella scritta.
      const { data } = await supabase.from("studio_static_items")
        .select("id, esito").in("id", ids).eq("brand", BRAND);
      return NextResponse.json({ ok: true, aggiornate: ((data as unknown[]) ?? []).length });
    }

    // Rigenerare le scartate: stesso riferimento, stessa lingua, prompt
    // nuovo. Le righe scartate NON si toccano — la storia dei tentativi è
    // ciò che dice se il problema è il riferimento o il prompt.
    if (azione === "rigenera_scartate") {
      const bid = Number(body.id);
      const L = await lotto(bid, BRAND);
      if (!L) return NextResponse.json({ ok: false, error: "Lotto inesistente" }, { status: 404 });

      const { data: scartate } = await supabase.from("studio_static_items")
        .select("*").eq("brand", BRAND).eq("batch_id", bid).eq("esito", "scartata");
      const righe = (scartate as Riga[]) ?? [];
      if (righe.length === 0) {
        return NextResponse.json({ ok: true, create: 0, nota: "Nessuna immagine scartata: non c'è niente da rifare." });
      }
      // Una scartata che ha già un tentativo nuovo non ne genera un terzo:
      // il conto delle copie deve restare quello che hai chiesto.
      const { data: gia } = await supabase.from("studio_static_items")
        .select("rigenerata_da").eq("brand", BRAND).eq("batch_id", bid).not("rigenerata_da", "is", null);
      const rifatte = new Set(((gia as { rigenerata_da: number }[]) ?? []).map((x) => x.rigenerata_da));
      const daRifare = righe.filter((r) => !rifatte.has(r.id));
      if (daRifare.length === 0) {
        return NextResponse.json({ ok: true, create: 0, nota: "Ogni scartata ha già un secondo tentativo in lotto." });
      }

      const nuove = daRifare.map((r) => ({
        brand: BRAND, batch_id: bid,
        ref_asset_id: r.ref_asset_id, ref_url: r.ref_url,
        lingua: r.lingua, variante: r.variante, angolo: r.angolo,
        // La struttura del riferimento si riusa: è la lettura cara, ed è
        // quella che NON dipende dal fatto che l'immagine sia venuta male.
        struttura: r.struttura,
        stato: "attesa", rigenerata_da: r.id,
      }));
      const { error } = await supabase.from("studio_static_items").insert(nuove);
      if (error) throw error;
      await supabase.from("studio_static_batches")
        .update({ stato: "in_corso", finito_il: null }).eq("id", bid).eq("brand", BRAND);
      return NextResponse.json({ ok: true, create: nuove.length });
    }

    if (azione === "elimina") {
      const bid = Number(body.id);
      if (!(await lotto(bid, BRAND))) return NextResponse.json({ ok: false, error: "Lotto inesistente" }, { status: 404 });
      // Le immagini già prodotte restano in libreria: sono state pagate, e un
      // lotto è un modo di ordinare il lavoro, non il proprietario del lavoro.
      const { error } = await supabase.from("studio_static_batches").delete().eq("id", bid).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true, verified: !(await lotto(bid, BRAND)) });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
