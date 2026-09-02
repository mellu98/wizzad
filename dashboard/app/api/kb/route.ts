import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { registra, ipDi } from "@/lib/audit";
import { apriSpazio, apriVisita, aggiornaVisita, chiGuarda, segnaLetta, slugLibero, ripristina } from "@/lib/kb";
import { slug } from "@/lib/kb-conti";
import { creaIdentita } from "@/lib/identita";
import { daHtml, sembraHtml, spezza, staccaTemplate, tagliPossibili, type PaginaImport } from "@/lib/kb-importa";
import { daMarkdown, sembraMarkdown } from "@/lib/kb-markdown";

export const dynamic = "force-dynamic";

// Le procedure del team: scritture.
//
// Ogni azione passa dallo STESSO controllo di permesso della lettura
// (`apriSpazio`), e non da un controllo scritto qui: un confine che vive in
// due posti è un confine che prima o poi diverge. Chi non può leggere lo
// spazio non può nemmeno sapere che esiste — le risposte sono 404, non 403.

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const chi = await chiGuarda();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const testo = (k: string) => (body[k] as string)?.trim() || null;

  try {
    // ── Uno spazio nuovo: lo crea chi ha un posto nell'account ────────────
    if (azione === "spazio_crea") {
      // Le procedure sono uno strumento interno: gli spazi li crea chi
      // gestisce la piattaforma, non un tenant.
      if (chi.ruolo !== "superadmin") {
        return NextResponse.json({ ok: false, error: "Gli spazi si creano dalla plancia." }, { status: 403 });
      }
      const nome = String(body.nome ?? "").trim();
      if (!nome) return NextResponse.json({ ok: false, error: "Serve il nome dello spazio" }, { status: 400 });
      const { data, error } = await supabase.from("kb_spazi").insert({
        brand: BRAND, nome, slug: slug(nome),
        descrizione: testo("descrizione"), icona: testo("icona"),
        percorso: body.percorso === true,
        ordine: Number(body.ordine) || 0,
      }).select("id, slug").single();
      if (error) {
        if (error.code === "23505") return NextResponse.json({ ok: false, error: "Esiste già uno spazio con questo nome." }, { status: 409 });
        throw error;
      }
      return NextResponse.json({ ok: true, ...(data as object) });
    }

    // Da qui in poi tutto passa per uno spazio, e il permesso è quello.
    const slugSpazio = String(body.spazio ?? "").trim();
    const aperto = slugSpazio ? await apriSpazio(slugSpazio) : null;
    if (slugSpazio && !aperto) {
      return NextResponse.json({ ok: false, error: "Spazio inesistente" }, { status: 404 });
    }

    // ── Le visite ─────────────────────────────────────────────────────────
    //
    // Aprire una visita è un diritto di chiunque possa LEGGERE lo spazio: sta
    // prima del controllo di scrittura, o un lettore non verrebbe mai contato
    // — cioè proprio la persona che questo registro esiste per seguire.
    if (azione === "visita_apri") {
      if (!aperto) return NextResponse.json({ ok: false, error: "Spazio inesistente" }, { status: 404 });
      const id = await apriVisita(
        aperto.spazio.id, Number(body.pagina_id) || null,
        ipDi(req), req.headers.get("user-agent"),
      );
      return NextResponse.json({ ok: true, visita: id });
    }

    if (azione === "visita_battito") {
      const id = Number(body.visita);
      if (!id) return NextResponse.json({ ok: false, error: "visita mancante" }, { status: 400 });
      await aggiornaVisita(id, Number(body.secondi) || 0, typeof body.fatto === "string" ? body.fatto : null);
      return NextResponse.json({ ok: true });
    }

    // Copiare un template è un gesto di chi LEGGE: il contatore sta prima
    // del controllo di scrittura, o conterebbe solo chi le procedure le
    // scrive — cioè quasi nessuno.
    if (azione === "template_usato") {
      if (!aperto) return NextResponse.json({ ok: false, error: "Spazio inesistente" }, { status: 404 });
      const id = Number(body.template_id);
      if (!id) return NextResponse.json({ ok: false, error: "template_id mancante" }, { status: 400 });
      const { data } = await supabase.from("kb_template")
        .select("usato").eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id).maybeSingle();
      const usato = (data as { usato: number } | null)?.usato;
      if (usato != null) {
        await supabase.from("kb_template").update({ usato: usato + 1 })
          .eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id);
      }
      return NextResponse.json({ ok: true });
    }

    if (azione === "letta") {
      const id = Number(body.pagina_id);
      if (!id || !aperto) return NextResponse.json({ ok: false, error: "pagina_id mancante" }, { status: 400 });
      await segnaLetta(id);
      return NextResponse.json({ ok: true });
    }

    if (!aperto?.puoScrivere) {
      return NextResponse.json({ ok: false, error: "Su questo spazio hai la sola lettura." }, { status: 403 });
    }

    if (azione === "ripristina") {
      const pid = Number(body.pagina_id), vid = Number(body.versione_id);
      if (!pid || !vid) return NextResponse.json({ ok: false, error: "servono pagina e versione" }, { status: 400 });
      const err = await ripristina(slugSpazio, pid, vid);
      if (err) return NextResponse.json({ ok: false, error: err }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    // ── Le pagine ─────────────────────────────────────────────────────────
    if (azione === "pagina_crea") {
      const titolo = String(body.titolo ?? "").trim() || "Senza titolo";
      const { data, error } = await supabase.from("kb_pagine").insert({
        brand: BRAND, spazio_id: aperto.spazio.id,
        parent_id: Number(body.parent_id) || null,
        titolo, slug: await slugLibero(aperto.spazio.id, titolo, BRAND),
        corpo: String(body.corpo ?? ""),
        ordine: Number(body.ordine) || 0,
        pubblicata: body.pubblicata !== false,
        aggiornato_da: chi.email,
      }).select("id, slug").single();
      if (error) throw error;
      return NextResponse.json({ ok: true, ...(data as object) });
    }

    if (azione === "pagina_salva") {
      const id = Number(body.pagina_id);
      if (!id) return NextResponse.json({ ok: false, error: "pagina_id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {
        aggiornato_il: new Date().toISOString(), aggiornato_da: chi.email,
      };
      if ("titolo" in body) patch.titolo = String(body.titolo ?? "").trim() || "Senza titolo";
      if ("corpo" in body) patch.corpo = String(body.corpo ?? "");
      if ("pubblicata" in body) patch.pubblicata = body.pubblicata !== false;
      if ("ordine" in body) patch.ordine = Number(body.ordine) || 0;
      if ("parent_id" in body) patch.parent_id = Number(body.parent_id) || null;
      // Il vincolo dello spazio nella WHERE e non solo nella lettura: senza,
      // un id di un altro spazio passerebbe il controllo del permesso e poi
      // scriverebbe dove non deve.
      const { error } = await supabase.from("kb_pagine").update(patch)
        .eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "pagina_elimina") {
      const id = Number(body.pagina_id);
      const { error } = await supabase.from("kb_pagine")
        .delete().eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── L'import ──────────────────────────────────────────────────────────
    //
    // Un export di Notion è HTML e arriva intero. Si guarda PRIMA quante
    // pagine darebbe ogni taglio — è l'unica domanda che l'import pone
    // davvero — e solo dopo si scrive.
    if (azione === "importa_anteprima" || azione === "importa") {
      // Importare scrive decine di pagine in un colpo: resta di chi gestisce.
      if (chi.ruolo !== "superadmin") {
        return NextResponse.json({ ok: false, error: "L'import si fa dalla plancia." }, { status: 403 });
      }
      const grezzo = typeof body.testo === "string" ? body.testo : "";
      if (grezzo.trim().length < 40) {
        return NextResponse.json({ ok: false, error: "Non c'è abbastanza testo da importare." }, { status: 400 });
      }
      // Notion esporta in due formati e li trattiamo come tali: dall'HTML si
      // ricava il markdown, dal markdown si toglie l'involucro (proprietà del
      // database, tag <aside>, immagini che puntano a una cartella che non
      // abbiamo). Quello che sparisce si conta e si dichiara in anteprima.
      const html = sembraHtml(grezzo);
      const pulito = !html && sembraMarkdown(grezzo) ? daMarkdown(grezzo) : null;
      const testoDoc = html ? daHtml(grezzo) : pulito ? pulito.corpo : grezzo;

      if (azione === "importa_anteprima") {
        return NextResponse.json({
          ok: true, html, tagli: tagliPossibili(testoDoc),
          immagini: pulito?.immagini ?? 0, proprieta: pulito?.proprieta ?? 0,
        });
      }

      // `?? 2` e non `|| 2`: zero è un taglio valido — significa «una pagina
      // sola» — e con l'or diventerebbe due, cioè l'opposto.
      const alberi = spezza(testoDoc, {
        taglio: Number(body.taglio ?? 2),
        profondita: Number(body.profondita) || 2,
      });
      if (!alberi.length) return NextResponse.json({ ok: false, error: "Con questo taglio non esce nessuna pagina." }, { status: 400 });

      // Le pagine si creano una alla volta e non in blocco: lo slug dipende
      // da quelli già presi, e un batch non può saperlo di sé stesso.
      let create = 0, aggiornate = 0, template = 0;
      // Le pagine già scritte in QUESTO import non si riusano.
      //
      // L'identità per titolo serve a reimportare senza duplicare, e vale fra
      // un import e l'altro. Dentro un documento solo non vale: FINALE ha
      // quattro sezioni intitolate «OUTCOME», e riusando la prima le altre
      // tre finivano nello storico invece che in pagina — tre sezioni
      // scomparse, senza un errore.
      //
      // Si prende la prima candidata NON ancora usata in questa passata: al
      // primo giro le sorelle nascono, ai giri dopo si riagganciano nello
      // stesso ordine.
      const usati = new Set<number>();
      const scrivi = async (p: PaginaImport, parent: number | null, ordine: number): Promise<void> => {
        // Una procedura si REIMPORTA. Il ciclo di questo sistema è
        // «trascrizione della call → la procedura migliora», quindi lo stesso
        // documento torna qui molte volte. Se ogni giro creasse una pagina
        // nuova, dopo un mese ci sarebbero cinque «(1) RICERCA PRODOTTO» e
        // nessuno saprebbe quale segue il coach — e la tappa resterebbe
        // agganciata alla prima, cioè alla più vecchia.
        //
        // Perciò: stesso titolo nello stesso spazio = stessa pagina. L'id
        // resta, e con lui restano il collegamento alla tappa, le letture e
        // i contatori dei template.
        // L'identità di una pagina è il titolo DENTRO IL SUO PADRE, non
        // dentro lo spazio. Un manuale vero ha «Agenda» sotto cinque call
        // diverse, e cercando per solo titolo la seconda sovrascriveva la
        // prima: quattordici sottopagine collassate in una all'import del
        // manuale del coach. Le procedure — che stanno alla radice e hanno
        // nomi distinti — si comportano esattamente come prima.
        const q = supabase.from("kb_pagine")
          .select("id, titolo, corpo").eq("brand", BRAND)
          .eq("spazio_id", aperto.spazio.id).eq("titolo", p.titolo);
        const { data: gia } = await (parent == null ? q.is("parent_id", null) : q.eq("parent_id", parent))
          .order("ordine");
        const vecchia = ((gia as { id: number; titolo: string; corpo: string }[]) ?? [])
          .find((x) => !usati.has(x.id)) ?? null;

        let id: number;
        if (vecchia) {
          // Prima di sostituire si registra un backup: è la regola già scritta
          // per la Bibbia, qui vale per la stessa ragione — «cosa diceva la
          // procedura il giorno in cui quel coach l'ha eseguita?» è la domanda
          // a cui serve saper rispondere.
          if (vecchia.corpo !== p.corpo) {
            await supabase.from("kb_pagine_versioni").insert({
              brand: BRAND, pagina_id: vecchia.id, titolo: vecchia.titolo,
              corpo: vecchia.corpo, motivo: "reimport", scritta_da: chi.email,
            });
          }
          const { error } = await supabase.from("kb_pagine").update({
            corpo: p.corpo, parent_id: parent, pubblicata: true,
            aggiornato_da: chi.email, aggiornato_il: new Date().toISOString(),
          }).eq("id", vecchia.id).eq("brand", BRAND);
          if (error) throw error;
          id = vecchia.id;
          usati.add(id);
          aggiornate += 1;
        } else {
          const { data, error } = await supabase.from("kb_pagine").insert({
            brand: BRAND, spazio_id: aperto.spazio.id, parent_id: parent,
            titolo: p.titolo, slug: await slugLibero(aperto.spazio.id, p.titolo, BRAND),
            corpo: p.corpo, ordine, pubblicata: true, aggiornato_da: chi.email,
          }).select("id").single();
          if (error) throw error;
          id = (data as { id: number }).id;
          usati.add(id);
          create += 1;
        }

        // Il recap e i prompt escono dal corpo e diventano template: sono le
        // due cose della procedura che non si leggono, si copiano. Restano
        // anche nel testo — lì sono contesto, qui sono uno strumento.
        const pezzi = staccaTemplate(p.corpo);
        if (pezzi.length) {
          // I template appartengono al testo: se il testo cambia, si rifanno.
          // Ma il contatore degli usi no — è il solo modo di sapere quali
          // servono davvero, e ricominciare da zero a ogni reimport lo
          // cancellerebbe proprio sui template più usati.
          const { data: prima } = await supabase.from("kb_template")
            .select("nome, usato").eq("brand", BRAND).eq("pagina_id", id);
          const usi = new Map(((prima as { nome: string; usato: number }[]) ?? [])
            .map((t) => [t.nome, t.usato ?? 0]));
          await supabase.from("kb_template").delete().eq("brand", BRAND).eq("pagina_id", id);

          const { error: e2 } = await supabase.from("kb_template").insert(
            pezzi.map((t, i) => ({
              brand: BRAND, spazio_id: aperto.spazio.id, pagina_id: id,
              nome: t.nome, tipo: t.tipo, corpo: t.corpo,
              quando: t.quando, modello: t.modello, allega: t.allega, atteso: t.atteso,
              ordine: i, usato: usi.get(t.nome) ?? 0,
            })),
          );
          // Un template non depositato non deve far fallire l'import della
          // pagina: il testo è la cosa, i template sono una comodità.
          if (!e2) template += pezzi.length;
        }

        for (let i = 0; i < p.figli.length; i += 1) await scrivi(p.figli[i], id, i);
      };
      // La numerazione riparte da dove finisce quello che c'è già: importare
      // un secondo documento non deve rimescolare l'indice del primo.
      const { data: ultime } = await supabase.from("kb_pagine")
        .select("ordine").eq("brand", BRAND).eq("spazio_id", aperto.spazio.id)
        .is("parent_id", null).order("ordine", { ascending: false }).limit(1);
      const da = (((ultime as { ordine: number }[]) ?? [])[0]?.ordine ?? -1) + 1;
      for (let i = 0; i < alberi.length; i += 1) await scrivi(alberi[i], null, da + i);

      return NextResponse.json({ ok: true, pagine: create, aggiornate, template });
    }

    // ── I template ────────────────────────────────────────────────────────
    //
    // La parte della procedura che non si legge: si copia. Un template si
    // aggiorna senza riscrivere la pagina, e il contatore degli usi è il solo
    // modo di sapere quali servono davvero.
    if (azione === "template_crea") {
      const { data, error } = await supabase.from("kb_template").insert({
        brand: BRAND, spazio_id: aperto.spazio.id,
        pagina_id: Number(body.pagina_id) || null,
        nome: String(body.nome ?? "").trim() || "Senza nome",
        tipo: String(body.tipo ?? "messaggio"),
        corpo: String(body.corpo ?? ""),
        quando: testo("quando"), modello: testo("modello"),
        allega: testo("allega"), atteso: testo("atteso"),
        ordine: Number(body.ordine) || 0,
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ ok: true, ...(data as object) });
    }

    if (azione === "template_salva") {
      const id = Number(body.template_id);
      if (!id) return NextResponse.json({ ok: false, error: "template_id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = { aggiornato_il: new Date().toISOString() };
      for (const k of ["nome", "tipo", "quando", "modello", "allega", "atteso"]) if (k in body) patch[k] = testo(k);
      if ("corpo" in body) patch.corpo = String(body.corpo ?? "");
      if ("ordine" in body) patch.ordine = Number(body.ordine) || 0;
      const { error } = await supabase.from("kb_template").update(patch)
        .eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "template_elimina") {
      const id = Number(body.template_id);
      const { error } = await supabase.from("kb_template")
        .delete().eq("id", id).eq("brand", BRAND).eq("spazio_id", aperto.spazio.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Gli inviti ────────────────────────────────────────────────────────
    //
    // Invitare è dare accesso a dei documenti aziendali: resta di chi possiede
    // l'account, non di un redattore invitato.
    if (azione === "invita" || azione === "revoca") {
      // Invitare qualcuno ai documenti interni è un atto di chi gestisce la
      // piattaforma: un redattore invitato scrive le procedure, non decide
      // chi altro le legge.
      if (chi.ruolo !== "superadmin") {
        return NextResponse.json({ ok: false, error: "Gli inviti si gestiscono dalla plancia." }, { status: 403 });
      }
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!email.includes("@")) return NextResponse.json({ ok: false, error: "Email non valida" }, { status: 400 });

      if (azione === "revoca") {
        const { error } = await supabase.from("kb_accessi")
          .delete().eq("brand", BRAND).eq("spazio_id", aperto.spazio.id).ilike("email", email);
        if (error) throw error;
        // Revocare deve chiudere la porta, non solo togliere un link: un
        // ospite senza più spazi resterebbe con le credenziali buone e una
        // pagina vuota, cioè un accesso attivo che sembra revocato.
        const chiuso = await chiudiSePiuNiente(email, BRAND);
        await registra({
          brand: BRAND, attore: chi.email, ruolo: chi.ruolo, azione: "kb_revoca",
          oggetto: `${aperto.spazio.nome} · ${email}`,
          dettaglio: { posto_rimosso: chiuso }, ip: ipDi(req),
        });
        return NextResponse.json({ ok: true, chiuso });
      }

      const { error } = await supabase.from("kb_accessi").insert({
        brand: BRAND, spazio_id: aperto.spazio.id, email,
        ruolo: body.ruolo === "redattore" ? "redattore" : "lettore",
        nota: testo("nota"), invitato_da: chi.email,
      });
      if (error) {
        if (error.code === "23505") return NextResponse.json({ ok: false, error: "Questa persona è già invitata qui." }, { status: 409 });
        throw error;
      }
      // Un invito senza una porta da cui entrare non è un invito: chi non ha
      // un posto nell'account non passa nemmeno dall'accesso. Qui gliene
      // viene dato uno di tipo `ospite`, che vale SOLO per le procedure — il
      // middleware non lo lascia arrivare da nessun'altra parte.
      const porta = await apriLaPorta(email, BRAND);
      // Un invito è un accesso a documenti aziendali: resta scritto nel
      // registro, come le altre cose che aprono una porta.
      await registra({
        brand: BRAND, attore: chi.email, ruolo: chi.ruolo, azione: "kb_invito",
        oggetto: `${aperto.spazio.nome} · ${email}`,
        dettaglio: { ruolo: body.ruolo ?? "lettore", posto: porta.posto }, ip: ipDi(req),
      });
      // La password si vede UNA volta, adesso: non è salvata da nessuna parte.
      return NextResponse.json({ ok: true, ...porta });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

// ── La porta ──────────────────────────────────────────────────────────────
//
// Un ospite entra dalla STESSA porta di tutti: identità su Supabase Auth più
// un posto in `account_members`. Non nasce un secondo sistema di accesso
// perché un confine che si fa rispettare in due posti prima o poi si fa
// rispettare in uno solo.
//
// Quello che cambia è il RUOLO: `ospite` non ha moduli, e il middleware lo
// tiene dentro `/procedure`. Non vede il P&L, non vede lo Studio, non vede
// gli altri spazi — vede le procedure a cui è stato invitato.

type Porta = { posto: "esisteva" | "creato"; email?: string; password?: string; nota?: string };

async function apriLaPorta(email: string, brand: string): Promise<Porta> {
  const supabase = getServerSupabase();
  const { data: acc } = await supabase.from("accounts").select("id").eq("brand", brand).maybeSingle();
  const accountId = (acc as { id: string } | null)?.id;
  if (!accountId) return { posto: "esisteva", nota: "Account non trovato: l'invito vale, ma il posto va dato a mano." };

  const { data: gia } = await supabase.from("account_members")
    .select("id").eq("brand", brand).eq("account_id", accountId).ilike("email", email).maybeSingle();
  if (gia) return { posto: "esisteva" };

  const idt = await creaIdentita(email);
  const { error } = await supabase.from("account_members")
    .insert({ brand, account_id: accountId, email, role: "ospite" });
  if (error) return { posto: "esisteva", nota: `Posto non creato: ${error.message}` };

  return idt.password
    ? { posto: "creato", email, password: idt.password }
    : { posto: "creato", email, nota: "Questa persona aveva già una password: entra con quella." };
}

/** Revocato l'ultimo spazio, il posto da ospite non ha più ragione di esistere. */
async function chiudiSePiuNiente(email: string, brand: string): Promise<boolean> {
  const supabase = getServerSupabase();
  const { count } = await supabase.from("kb_accessi")
    .select("id", { count: "exact", head: true }).eq("brand", brand).ilike("email", email);
  if ((count ?? 0) > 0) return false;

  const { data: acc } = await supabase.from("accounts").select("id").eq("brand", brand).maybeSingle();
  const accountId = (acc as { id: string } | null)?.id;
  if (!accountId) return false;

  // Solo gli ospiti: un membro del team invitato a uno spazio non perde il
  // posto nell'azienda perché gli è stato tolto un documento.
  const { data: m } = await supabase.from("account_members")
    .select("id, role").eq("brand", brand).eq("account_id", accountId).ilike("email", email).maybeSingle();
  const membro = m as { id: number; role: string } | null;
  if (!membro || membro.role !== "ospite") return false;

  await supabase.from("account_members").delete().eq("brand", brand).eq("id", membro.id);
  return true;
}
