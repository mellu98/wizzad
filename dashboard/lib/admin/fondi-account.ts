import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Fondere un account in un altro, e poi spegnerlo.
//
// Il caso reale: un tenant nato doppio (nevo e nevo-official) o nato nel
// posto sbagliato. Il CONTENUTO — ads, avatar, libreria, Bibbia, foto del
// prodotto, Clipping — si trasferisce spostando le righe (gli id non
// cambiano, quindi i riferimenti interni restano validi); tutto il resto ha
// una regola dichiarata:
//
// - lo STORICO DI SPESA (ai_spend, ai_usage, studio_jobs, tool_runs,
//   agent_runs) resta sul brand morente: quella spesa è stata fatta da lui,
//   e riscriverla gonfierebbe i conti del destinatario;
// - i DATI DI PIATTAFORMA (ordini, spesa ads, tracking) non si fondono:
//   mescolare i fatti di due negozi rompe il P&L di entrambi;
// - le CREDENZIALI non si spostano MAI da sole: chiavi MCP revocate,
//   integrazioni lasciate morire con l'account, membri NON travasati
//   (spostare una persona è dare un accesso, non spostare un dato);
// - i CONFLITTI si dichiarano: avatar e luoghi omonimi si rinominano,
//   lo stile con lo stesso slug lo vince il destinatario, la sezione di
//   Bibbia doppia finisce nello storico (bibbia_versions) del destinatario
//   invece di sovrascrivere o sparire.
//
// Ogni passo produce una riga di report: la fusione è un'operazione da
// leggere, non da credere.

type SB = ReturnType<typeof getServerSupabase>;

export type EsitoFusione = {
  ok: boolean;
  report: string[];
  error?: string;
};

async function contaBrand(sb: SB, tabella: string, brand: string): Promise<number> {
  const { count } = await sb.from(tabella).select("id", { count: "exact", head: true }).eq("brand", brand);
  return count ?? 0;
}

/** UPDATE brand diretto per le tabelle senza vincoli di unicità sul nome. */
async function sposta(sb: SB, tabella: string, da: string, a: string, report: string[]): Promise<void> {
  const n = await contaBrand(sb, tabella, da);
  if (n === 0) return;
  const { error } = await sb.from(tabella).update({ brand: a }).eq("brand", da);
  if (error) throw new Error(`${tabella}: ${error.message}`);
  report.push(`${tabella}: ${n} righe trasferite`);
}

/** Sposta rinominando in caso di omonimia (avatar e luoghi: unique brand+name). */
async function spostaConNome(sb: SB, tabella: string, da: string, a: string, report: string[]): Promise<void> {
  const { data } = await sb.from(tabella).select("id, name").eq("brand", da);
  const righe = (data as { id: number; name: string }[]) ?? [];
  if (righe.length === 0) return;
  const { data: esistenti } = await sb.from(tabella).select("name").eq("brand", a);
  const presi = new Set(((esistenti as { name: string }[]) ?? []).map((r) => r.name));
  let rinominati = 0;
  for (const r of righe) {
    let nome = r.name;
    if (presi.has(nome)) {
      nome = `${r.name} (${da})`;
      let i = 2;
      while (presi.has(nome)) nome = `${r.name} (${da} ${i++})`;
      rinominati++;
    }
    const { error } = await sb.from(tabella).update({ brand: a, name: nome }).eq("id", r.id);
    if (error) throw new Error(`${tabella} #${r.id}: ${error.message}`);
    presi.add(nome);
  }
  report.push(`${tabella}: ${righe.length} trasferiti${rinominati ? `, ${rinominati} rinominati per omonimia` : ""}`);
}

export async function fondiEdEliminaAccount(da: string, a: string): Promise<EsitoFusione> {
  const sb = getServerSupabase();
  const report: string[] = [];
  if (!da || !a || da === a) return { ok: false, report, error: "brand di origine e destinazione devono esistere ed essere diversi" };

  const [{ data: accDa }, { data: accA }] = await Promise.all([
    sb.from("accounts").select("brand, name").eq("brand", da).maybeSingle(),
    sb.from("accounts").select("brand, name").eq("brand", a).maybeSingle(),
  ]);
  if (!accDa) return { ok: false, report, error: `account «${da}» inesistente` };
  if (!accA) return { ok: false, report, error: `account destinatario «${a}» inesistente` };

  // Un job ancora in corsa scrive l'asset col brand della SUA riga: fondere
  // adesso significherebbe consegnare quella generazione a un account morto.
  // Si aspetta che finisca — è questione di minuti, non un limite.
  const { count: inCorsa } = await sb.from("studio_jobs")
    .select("id", { count: "exact", head: true }).eq("brand", da).in("status", ["queued", "running"]);
  if ((inCorsa ?? 0) > 0) {
    return { ok: false, report, error: `«${da}» ha ${inCorsa} generazioni ancora in corso: aspetta che finiscano e rilancia la fusione` };
  }

  try {
    // ── Lo Studio: prima i contenitori, poi ciò che li usa. Gli id non
    //    cambiano, quindi avatar_id/folder_id/luogo_id restano validi.
    await sposta(sb, "studio_folders", da, a, report);
    await spostaConNome(sb, "studio_avatars", da, a, report);
    await spostaConNome(sb, "studio_luoghi", da, a, report);
    await sposta(sb, "studio_projects", da, a, report);
    await sposta(sb, "studio_scenes", da, a, report);
    await sposta(sb, "studio_assets", da, a, report);
    await sposta(sb, "studio_static_batches", da, a, report);
    await sposta(sb, "studio_static_items", da, a, report);
    await sposta(sb, "studio_style_proposte", da, a, report);

    // Stili scrivibili: lo slug è unico per brand, e il destinatario VINCE —
    // uno stile che cambia sotto i piedi sono venti clip diverse dal solito.
    {
      const { data } = await sb.from("studio_styles").select("id, slug").eq("brand", da);
      const righe = (data as { id: number; slug: string }[]) ?? [];
      if (righe.length) {
        const { data: suoi } = await sb.from("studio_styles").select("slug").eq("brand", a);
        const presi = new Set(((suoi as { slug: string }[]) ?? []).map((r) => r.slug));
        let scartati = 0;
        for (const r of righe) {
          if (presi.has(r.slug)) {
            await sb.from("studio_styles").delete().eq("id", r.id);
            scartati++;
          } else {
            const { error } = await sb.from("studio_styles").update({ brand: a }).eq("id", r.id);
            if (error) throw new Error(`studio_styles #${r.id}: ${error.message}`);
          }
        }
        report.push(`studio_styles: ${righe.length - scartati} trasferiti${scartati ? `, ${scartati} scartati (slug già presente: vince il destinatario)` : ""}`);
      }
    }

    // ── La Bibbia: viaggiano solo le sezioni, i doppi finiscono nello
    //    storico del destinatario invece di sovrascrivere in silenzio.
    {
      const { data } = await sb.from("bibbia_sections").select("id, path, title, content, folder_id").eq("brand", da);
      const righe = (data as { id: number; path: string; title: string; content: string | null; folder_id: number | null }[]) ?? [];
      let spostate = 0, inStorico = 0;
      for (const r of righe) {
        let q = sb.from("bibbia_sections").select("id, content").eq("brand", a).eq("path", r.path);
        q = r.folder_id === null ? q.is("folder_id", null) : q.eq("folder_id", r.folder_id);
        const { data: sua } = await q.maybeSingle();
        if (!sua) {
          const { error } = await sb.from("bibbia_sections").update({ brand: a }).eq("id", r.id);
          if (error) throw new Error(`bibbia ${r.path}: ${error.message}`);
          spostate++;
        } else {
          const target = sua as { id: number; content: string | null };
          if ((r.content ?? "").trim() && !(target.content ?? "").trim()) {
            // il destinatario ha la sezione ma VUOTA: il contenuto pieno vince
            await sb.from("bibbia_versions").insert({ brand: a, path: r.path, folder_id: r.folder_id, title: r.title, content: target.content ?? "", motivo: `fusione da ${da}: sezione vuota sostituita`, attore: "superadmin" });
            const { error } = await sb.from("bibbia_sections").update({ content: r.content }).eq("id", target.id);
            if (error) throw new Error(`bibbia ${r.path}: ${error.message}`);
          } else if ((r.content ?? "").trim()) {
            // entrambe piene: quella in arrivo va nello storico, non si perde
            await sb.from("bibbia_versions").insert({ brand: a, path: r.path, folder_id: r.folder_id, title: r.title, content: r.content ?? "", motivo: `fusione da ${da}: il destinatario aveva già la sezione`, attore: "superadmin" });
            inStorico++;
          }
          await sb.from("bibbia_sections").delete().eq("id", r.id);
        }
      }
      if (righe.length) report.push(`bibbia: ${spostate} sezioni trasferite${inStorico ? `, ${inStorico} doppie salvate nello storico del destinatario` : ""}`);
    }
    await sposta(sb, "bibbia_versions", da, a, report);
    await sposta(sb, "bibbia_proposals", da, a, report);

    // Le foto vere del prodotto: sono le referenze che entrano nelle
    // generazioni — lasciarle indietro è consegnare un brand senza prodotto.
    await sposta(sb, "product_shots", da, a, report);

    // ── Il Clipping: progetti, momenti e account seguiti sono contenuto.
    await sposta(sb, "clip_projects", da, a, report);
    await sposta(sb, "clip_moments", da, a, report);
    // Gli account seguiti hanno una unique (brand, piattaforma, handle): se il
    // destinatario segue già lo stesso profilo, le fotografie e i post del
    // morente si RIPUNTANO sul suo account — la storia si somma, non si perde.
    {
      const { data } = await sb.from("clip_accounts").select("id, piattaforma, handle").eq("brand", da);
      const righe = (data as { id: number; piattaforma: string; handle: string }[]) ?? [];
      if (righe.length) {
        const { data: suoi } = await sb.from("clip_accounts").select("id, piattaforma, handle").eq("brand", a);
        const mappa = new Map(((suoi as { id: number; piattaforma: string; handle: string }[]) ?? [])
          .map((r) => [`${r.piattaforma}·${r.handle}`, r.id]));
        let uniti = 0;
        for (const r of righe) {
          const gia = mappa.get(`${r.piattaforma}·${r.handle}`);
          if (gia) {
            await sb.from("clip_snapshots").update({ account_id: gia }).eq("brand", da).eq("account_id", r.id);
            // I post hanno una unique (account_id, post_ref): quelli che il
            // destinatario ha già si scartano, gli altri si ripuntano.
            const { data: refs } = await sb.from("clip_posts").select("post_ref").eq("brand", a).eq("account_id", gia);
            const presi = ((refs as { post_ref: string }[]) ?? []).map((x) => x.post_ref);
            if (presi.length) await sb.from("clip_posts").delete().eq("brand", da).eq("account_id", r.id).in("post_ref", presi);
            await sb.from("clip_posts").update({ account_id: gia }).eq("brand", da).eq("account_id", r.id);
            const { error } = await sb.from("clip_accounts").delete().eq("id", r.id);
            if (error) throw new Error(`clip_accounts #${r.id}: ${error.message}`);
            uniti++;
          } else {
            const { error } = await sb.from("clip_accounts").update({ brand: a }).eq("id", r.id);
            if (error) throw new Error(`clip_accounts #${r.id}: ${error.message}`);
          }
        }
        report.push(`clip_accounts: ${righe.length - uniti} trasferiti${uniti ? `, ${uniti} uniti a profili già seguiti dal destinatario` : ""}`);
      }
    }
    await sposta(sb, "clip_snapshots", da, a, report);
    await sposta(sb, "clip_posts", da, a, report);

    // ── Ciò che NON si trasferisce, dichiarato.
    const spesa = await contaBrand(sb, "ai_spend", da);
    if (spesa > 0) report.push(`storico spesa: ${spesa} righe restano su «${da}» (la spesa è di chi l'ha fatta)`);

    // ── Lo spegnimento: chiavi revocate, membri e account via.
    const chiavi = await contaBrand(sb, "mcp_keys", da);
    await sb.from("mcp_keys").update({ revoked: true }).eq("brand", da);
    if (chiavi > 0) report.push(`mcp_keys: ${chiavi} chiavi revocate`);
    const membri = await contaBrand(sb, "account_members", da);
    await sb.from("account_members").delete().eq("brand", da);
    if (membri > 0) report.push(`membri: ${membri} rimossi (un accesso non si trasferisce da solo)`);
    const { error: accErr } = await sb.from("accounts").delete().eq("brand", da);
    if (accErr) throw new Error(`accounts: ${accErr.message}`);
    report.push(`account «${da}» eliminato — l'anagrafica in brands resta come storico`);

    // Rilettura: l'origine non deve avere più contenuto Studio.
    const residui = await contaBrand(sb, "studio_projects", da);
    if (residui > 0) return { ok: false, report, error: `verifica fallita: ${residui} progetti ancora su «${da}»` };

    return { ok: true, report };
  } catch (e) {
    return { ok: false, report, error: e instanceof Error ? e.message : String(e) };
  }
}
