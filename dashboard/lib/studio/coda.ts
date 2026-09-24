import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo, conBrand } from "@/lib/brand";
import {
  posti, prossime, riprova, pianoAccodamento, prontaPerAvvio, attesaScaduta,
  IN_VOLO_TOTALE,
  type VoceCoda, type TipoVoce, type ScenaCoda,
} from "@/lib/studio/coda-conti";
import { capienzaFornitore } from "@/lib/studio/saldo";
import { brandConFunzione } from "@/lib/funzioni";
import { generaImmagineScena, generaVideoScena, generaLipSyncScena } from "@/lib/studio/genera-scena";
import { dopoFallimento } from "@/lib/studio/stato-scena";

/**
 * L'esecutore della coda: accoda, avanza, risponde.
 *
 * Il MOTORE non è un processo che gira sempre — su serverless non esiste — ma
 * tre momenti che già accadono:
 *
 *   1. il **callback del fornitore**: ogni generazione che finisce libera un
 *      posto e tira la prossima. È questo che fa avanzare un batch a scheda
 *      chiusa: il fornitore stesso fa da metronomo;
 *   2. il **polling della pagina** (`/api/studio/refresh`): chi guarda spinge;
 *   3. la **rotta della coda**, quando si accoda o si chiede lo stato.
 *
 * Le DECISIONI (posti, turno, riprova, prontezza) stanno in `coda-conti.ts`,
 * puro e provato: qui c'è solo il ferro — leggere, reclamare, eseguire,
 * scrivere. La matematica non si prova guardando una coda girare.
 */

type RigaCoda = {
  id: number; brand: string; project_id: number; scene_id: number;
  tipo: TipoVoce; ordine: number; tentativi: number;
  riprova_dopo: string | null; creato_il: string;
};

export type EsitoAvanzamento = {
  esaminate: number;
  avviate: number;
  chiuse_inutili: number;
  fallite: number;
  in_attesa_frame: number;
  sospese: number;
};

const ADESSO = () => new Date().toISOString();

// ─────────────────────────────────────────────────────────────
// Accodare
// ─────────────────────────────────────────────────────────────

/**
 * Mette in coda tutto ciò che manca a un progetto.
 *
 * Il piano lo decide `pianoAccodamento` (puro): immagine dove manca il frame,
 * clip dove manca la clip, ridoppio dove la variante ha lasciato `ritocco`.
 * Le voci aperte di un accodamento precedente vengono SOSTITUITE, non
 * affiancate: due «Genera tutto» di fila devono valere uno, e l'indice unico
 * sulle aperte è la rete sotto questa scelta.
 */
export async function accodaProgetto(
  progettoId: number,
  opts: { fase?: "tutto" | "frame" } = {},
): Promise<
  { ok: true; immagini: number; clip: number; ridoppi: number; totale: number; capienza?: CapienzaBatch }
  | { ok: false; error: string }
> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { data: scRes, error: e1 } = await supabase.from("studio_scenes")
    .select("id, idx, prompt, direttive, start_image_url, video_url, status, parent_scene_id")
    .eq("project_id", progettoId).eq("brand", BRAND).order("idx");
  if (e1) return { ok: false, error: e1.message };
  const scene = (scRes as ScenaCoda[]) ?? [];
  if (scene.length === 0) return { ok: false, error: "Il progetto non ha scene" };

  // La fase «frame»: si accodano SOLO le immagini, le clip aspettano una
  // conferma. È l'unica revisione del flusso che salta un conto: i frame
  // costano centesimi, le clip mezzo euro l'una — rivedere 8 immagini prima
  // di pagare 60 secondi di clip è il gesto più economico dello Studio.
  // Cosa è già in volo per queste scene: i job del fornitore ancora aperti.
  // Senza questo, ripremere «Genera tutto» con un frame in generazione ne
  // accodava un secondo (vedi `pianoAccodamento`).
  const { data: jobsAperti } = await supabase.from("studio_jobs")
    .select("scene_id, kind").eq("project_id", progettoId).eq("brand", BRAND)
    .in("status", ["queued", "running"]).not("scene_id", "is", null);
  const inVolo = { immagine: new Set<number>(), video: new Set<number>() };
  for (const j of ((jobsAperti as { scene_id: number; kind: string }[]) ?? [])) {
    (j.kind === "video" ? inVolo.video : inVolo.immagine).add(j.scene_id);
  }
  const pianoIntero = pianoAccodamento(scene, inVolo);
  const piano = opts.fase === "frame"
    ? pianoIntero.filter((v) => v.tipo === "immagine")
    : pianoIntero;

  // La capienza si dichiara QUI, non solo nel bottone della pagina: la coda
  // è entrata una volta con un saldo che copriva 11 generazioni su 16, e il
  // muro si è scoperto a metà batch. Dichiarare non blocca — un batch
  // parziale è legittimo — ma chi accoda deve sapere prima quante ne coprono
  // i crediti. Best-effort: se il saldo non si legge, il batch parte come
  // prima e la capienza resta assente.
  const capienza = await capienzaBatch(piano).catch(() => undefined);

  // Le aperte del giro prima si chiudono PRIMA di inserire: così il batch
  // nuovo entra in un colpo solo senza scontrarsi con l'indice unico, e la
  // storia di cosa è stato sostituito resta scritta.
  await supabase.from("studio_coda")
    .update({ stato: "annullata", errore: "sostituita da un nuovo accodamento", aggiornato_il: ADESSO() })
    .eq("project_id", progettoId).eq("brand", BRAND).eq("stato", "in_attesa");

  if (piano.length > 0) {
    const { error: e2 } = await supabase.from("studio_coda").insert(
      piano.map((v) => ({
        brand: BRAND, project_id: progettoId,
        scene_id: v.scene_id, tipo: v.tipo, ordine: v.ordine,
      })),
    );
    if (e2) return { ok: false, error: e2.message };
  }

  return {
    ok: true,
    immagini: piano.filter((v) => v.tipo === "immagine").length,
    clip: piano.filter((v) => v.tipo === "video").length,
    ridoppi: piano.filter((v) => v.tipo === "lipsync").length,
    totale: piano.length,
    capienza,
  };
}

export type CapienzaBatch = {
  /** quante generazioni del batch il saldo copre, contate nell'ordine della coda */
  coperte: number;
  totale: number;
  /** true quando il saldo non copre tutto: chi accoda deve saperlo PRIMA */
  a_rischio: boolean;
};

/**
 * Quante voci del piano copre il saldo del fornitore, nell'ordine in cui la
 * coda le avvierà. Si misura sulla cosa cara: il conto usa il consumo tipico
 * per tipo (`capienzaFornitore`), quindi è una stima dichiarata, non una
 * promessa — ma trasforma «il muro a metà batch» in un numero letto prima.
 */
async function capienzaBatch(
  piano: { tipo: "immagine" | "video" | "lipsync" }[],
): Promise<CapienzaBatch | undefined> {
  if (piano.length === 0) return undefined;
  const immagini = piano.filter((v) => v.tipo === "immagine").length;
  const video = piano.length - immagini;
  const [capImg, capVid] = await Promise.all([
    immagini > 0 ? capienzaFornitore({ kind: "image", model: null, chieste: immagini }) : null,
    video > 0 ? capienzaFornitore({ kind: "video", model: null, chieste: video }) : null,
  ]);
  // `coperte` è quante generazioni di quel tipo il saldo regge da solo; il
  // batch le consuma insieme, quindi il conto onesto tiene il minimo
  // dichiarato per tipo, non la somma dei due ottimismi. `null` significa
  // «non lo sappiamo»: non si trasforma in zero né in tutto coperto.
  const copImg = capImg ? Math.min(immagini, Math.max(0, capImg.coperte ?? immagini)) : immagini;
  const copVid = capVid ? Math.min(video, Math.max(0, capVid.coperte ?? video)) : video;
  const coperte = copImg + copVid;
  return { coperte, totale: piano.length, a_rischio: coperte < piano.length };
}

/** Ferma la coda di un progetto: le voci aperte si annullano, i job in volo arrivano comunque. */
export async function annullaCodaProgetto(progettoId: number): Promise<number> {
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("studio_coda")
    .update({ stato: "annullata", errore: "fermata dal progetto", aggiornato_il: ADESSO() })
    .eq("project_id", progettoId).eq("brand", BRAND).eq("stato", "in_attesa")
    .select("id");
  return (data ?? []).length;
}

// ─────────────────────────────────────────────────────────────
// Avanzare
// ─────────────────────────────────────────────────────────────

/**
 * Il giro del motore: guarda i posti, sceglie a turno, avvia.
 *
 * Attraversa i tenant DI PROPOSITO — è l'unico modo di applicare il tetto
 * complessivo e il giro equo fra i brand — ma ogni esecuzione avviene dentro
 * `conBrand(voce.brand)`: la generazione stessa rilegge tutto col confine
 * giusto, e un id sbagliato nella coda produce «scena inesistente», non la
 * scena di un altro.
 *
 * `limite` tiene il giro dentro i tempi di una richiesta serverless: ogni
 * avvio è una chiamata al fornitore (~1-2s), e chi chiama sa quanto tempo ha.
 */
export async function avanzaCoda(limite = 6): Promise<EsitoAvanzamento> {
  const supabase = getServerSupabase();
  const esito: EsitoAvanzamento = {
    esaminate: 0, avviate: 0, chiuse_inutili: 0, fallite: 0, in_attesa_frame: 0, sospese: 0,
  };

  // 0) Le prese orfane. Fra il reclamo («avviata») e la scrittura del job c'è
  //    una finestra di secondi: se il processo muore lì — deploy, timeout,
  //    crash — la voce resta «avviata» senza job, e nessuno la guarderebbe
  //    mai più. Dieci minuti dopo si riporta in attesa con un tentativo in
  //    più: è la stessa famiglia di chiudiJobScaduti, per la stessa ragione.
  // audit-tenant: ok — riparazione del drain su tutti i tenant: rimette in attesa voci reclamate da un processo morto, non legge dati di nessuno
  await supabase.from("studio_coda")
    .update({ stato: "in_attesa", errore: "presa orfana: il processo è morto fra il reclamo e l'avvio", aggiornato_il: ADESSO() })
    .eq("stato", "avviata").is("job_id", null)
    .lt("aggiornato_il", new Date(Date.now() - 10 * 60_000).toISOString());

  // 1) Quanto vola già, per brand. Serve al conteggio dei posti, quindi è
  //    per costruzione su tutti i tenant.
  // audit-tenant: ok — il drain della coda conta i job in volo di TUTTI i brand per applicare il tetto complessivo; nessun dato esce verso un tenant
  const { data: voloRes } = await supabase.from("studio_jobs")
    .select("brand").in("status", ["queued", "running"]);
  const inVolo = new Map<string, number>();
  for (const r of ((voloRes as { brand: string }[]) ?? [])) {
    inVolo.set(r.brand, (inVolo.get(r.brand) ?? 0) + 1);
  }
  const totaleInVolo = [...inVolo.values()].reduce((s, n) => s + n, 0);
  if (totaleInVolo >= IN_VOLO_TOTALE) return esito;

  // 1.5) Il frame arrivato SBLOCCA l'attesa. Una clip che aspetta il suo frame
  //      torna in attesa con `riprova_dopo` a +90s — ma il callback che
  //      consegna il frame può arrivare PRIMA di quella scadenza: quel giro la
  //      salterebbe, e a scheda chiusa non resta nessun motore a riprenderla
  //      fino al cron. Trovato dal vivo nel collaudo, non ragionando.
  //      Solo le voci mai tentate (tentativi=0): l'attesa del frame non
  //      consuma tentativi per scelta, quindi è il discriminatore che separa
  //      chi aspetta da chi è in backoff per un errore vero — un backoff non
  //      si accorcia perché è arrivato un frame.
  // audit-tenant: ok — sblocco della coda condivisa su tutti i brand; ogni voce viene poi eseguita dentro conBrand(voce.brand)
  const { data: atteseRes } = await supabase.from("studio_coda")
    .select("id, scene_id, tipo").eq("stato", "in_attesa").eq("tentativi", 0)
    .in("tipo", ["video", "lipsync"]).not("riprova_dopo", "is", null).limit(50);
  const attese = (atteseRes as { id: number; scene_id: number; tipo: string }[]) ?? [];
  if (attese.length > 0) {
    // audit-tenant: ok — rilettura di servizio delle sole scene in attesa, per capire se il materiale atteso è arrivato; niente esce verso un tenant
    const { data: scRes } = await supabase.from("studio_scenes")
      .select("id, start_image_url, video_url").in("id", attese.map((a) => a.scene_id));
    const scene = new Map(((scRes as { id: number; start_image_url: string | null; video_url: string | null }[]) ?? []).map((s) => [s.id, s]));
    const sbloccate = attese.filter((a) => {
      const s = scene.get(a.scene_id);
      // La clip aspetta il frame; il ridoppio aspetta la clip.
      return a.tipo === "video" ? !!s?.start_image_url : !!s?.video_url;
    }).map((a) => a.id);
    if (sbloccate.length > 0) {
      // audit-tenant: ok — sblocco per id sulla coda condivisa fra i tenant; le voci vengono poi eseguite dentro conBrand(voce.brand)
      await supabase.from("studio_coda")
        .update({ riprova_dopo: null, aggiornato_il: ADESSO() }).in("id", sbloccate);
    }
  }

  // 2) Le voci aperte, in ordine. Tutti i brand: il turno lo decide prossime().
  // audit-tenant: ok — stessa ragione: il round-robin fra i brand esiste solo guardandoli tutti; ogni voce viene poi eseguita dentro conBrand(voce.brand)
  const { data: codaRes } = await supabase.from("studio_coda")
    .select("id, brand, project_id, scene_id, tipo, ordine, tentativi, riprova_dopo, creato_il")
    .eq("stato", "in_attesa")
    .order("ordine").order("id")
    .limit(200);
  const aperte = (codaRes as RigaCoda[]) ?? [];
  if (aperte.length === 0) return esito;

  const adesso = ADESSO();
  const perBrand = new Map<string, number>();
  for (const b of new Set(aperte.map((v) => v.brand))) {
    perBrand.set(b, posti(inVolo.get(b) ?? 0, totaleInVolo).liberi);
  }
  // La corsia preferenziale del piano C: dentro il giro, i suoi brand passano
  // per primi. Una query per giro sui soli brand in coda; se fallisce, il
  // giro resta il round-robin di sempre — la corsia è un privilegio, non una
  // dipendenza.
  const corsia = await brandConFunzione("corsia_preferenziale", [...perBrand.keys()]).catch(() => new Set<string>());
  const scelte = prossime(
    aperte.map((v) => ({
      id: v.id, brand: v.brand, progetto: v.project_id,
      tipo: v.tipo === "immagine" ? "image" as const : "video" as const,
      ordine: v.ordine, tentativi: v.tentativi,
      // Postgres restituisce «+00:00», noi scriviamo «Z»: due formati dello
      // stesso istante che confrontati come STRINGHE possono mentire quando
      // condividono il prefisso. Si normalizza qui, una volta, invece di
      // insegnare alla funzione pura i dialetti del database.
      riprova_dopo: v.riprova_dopo ? new Date(v.riprova_dopo).toISOString() : null,
    })),
    perBrand, adesso, corsia,
  ).slice(0, Math.min(limite, IN_VOLO_TOTALE - totaleInVolo));

  const perId = new Map(aperte.map((v) => [v.id, v]));

  for (const scelta of scelte) {
    const voce = perId.get(scelta.id)!;
    esito.esaminate += 1;

    // LA PRESA, atomica: due drain in parallelo (callback + polling arrivano
    // insieme) non devono avviare la stessa voce due volte. Chi vince questo
    // UPDATE condizionato la esegue; chi perde passa oltre.
    const { data: presa } = await supabase.from("studio_coda")
      .update({ stato: "avviata", aggiornato_il: ADESSO() })
      .eq("id", voce.id).eq("stato", "in_attesa").select("id");
    if (!presa || presa.length === 0) continue;

    // La rete sotto l'esecuzione: qualunque cosa lanci, la voce reclamata non
    // resta appesa in «avviata» — un errore imprevisto la chiude come fallita
    // col suo motivo, che è meglio di una voce fantasma che nessuno rivedrà.
    try {
      await eseguiVoce(voce, esito);
    } catch (e) {
      await chiudi(voce.id, "fallita", e instanceof Error ? e.message : String(e), { id: voce.scene_id, brand: voce.brand, tipo: voce.tipo });
      esito.fallite += 1;
    }
  }

  return esito;
}

/**
 * Una voce reclamata si esegue, e comunque vada la voce esce dalla presa:
 * torna in attesa (riprova, frame mancante), si chiude (fatta, fallita), o
 * resta avviata col suo job. Una voce che resta «avviata» senza job è lo
 * stesso buco del job senza riga: un lavoro che nessuno sta guardando.
 */
async function eseguiVoce(voce: RigaCoda, esito: EsitoAvanzamento): Promise<void> {
  const supabase = getServerSupabase();

  // Lo stato VERO della scena, riletto adesso: la coda può essere vecchia di
  // minuti, e la dipendenza clip→frame si risolve qui, non all'accodamento.
  const { data: scRes } = await supabase.from("studio_scenes")
    .select("id, start_image_url, video_url, status")
    .eq("id", voce.scene_id).eq("brand", voce.brand).maybeSingle();
  const scena = scRes as Pick<ScenaCoda, "start_image_url" | "video_url" | "status"> | null;

  if (!scena) {
    await chiudi(voce.id, "fallita", "la scena non esiste più");
    esito.fallite += 1;
    return;
  }

  const pronta = prontaPerAvvio(voce.tipo, scena);

  if (pronta.esito === "inutile") {
    await chiudi(voce.id, "fatta", pronta.motivo);
    esito.chiuse_inutili += 1;
    return;
  }

  if (pronta.esito === "aspetta") {
    if (attesaScaduta(voce.creato_il, ADESSO())) {
      await chiudi(voce.id, "fallita", `${pronta.motivo} — e dopo 40 minuti non sta arrivando: la sua generazione è fallita o non è mai partita`, { id: voce.scene_id, brand: voce.brand, tipo: voce.tipo });
      esito.fallite += 1;
      return;
    }
    // Si torna in attesa senza contare un tentativo: aspettare un frame non è
    // un fallimento, e bruciare i tre tentativi sull'attesa lascerebbe la clip
    // senza tentativi veri quando il frame finalmente arriva.
    await supabase.from("studio_coda").update({
      stato: "in_attesa", errore: pronta.motivo,
      riprova_dopo: new Date(Date.now() + 90_000).toISOString(),
      aggiornato_il: ADESSO(),
    }).eq("id", voce.id);
    esito.in_attesa_frame += 1;
    return;
  }

  // L'esecuzione avviene DENTRO il brand della voce: da qui in giù ogni
  // helper della catena — budget, modelli, stile, lingua — legge il tenant
  // giusto anche se è stato scritto domani.
  const r = await conBrand(voce.brand, () => {
    if (voce.tipo === "immagine") return generaImmagineScena(voce.scene_id);
    if (voce.tipo === "video") return generaVideoScena(voce.scene_id);
    return generaLipSyncScena(voce.scene_id);
  }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e), status: 500 }));

  if (r.ok) {
    await supabase.from("studio_coda").update({
      stato: "avviata", job_id: Number(r.job_id) || null, errore: null, aggiornato_il: ADESSO(),
    }).eq("id", voce.id);
    esito.avviate += 1;
    return;
  }

  const decisione = riprova(r.error, voce.tentativi);

  if (decisione.azione === "arrenditi") {
    await chiudi(voce.id, "fallita", `${r.error} (${decisione.motivo})`, { id: voce.scene_id, brand: voce.brand, tipo: voce.tipo });
    esito.fallite += 1;
    return;
  }

  const fra = new Date(Date.now() + decisione.fra * 1000).toISOString();

  if (decisione.azione === "sospendi") {
    // Il conto del fornitore è a secco: fermare SOLO questa voce farebbe
    // sbattere le altre contro lo stesso muro, una alla volta — il grappolo
    // di errori identici che la coda esiste per eliminare. Si sospende tutto
    // il brand: alla ricarica, la coda riparte da sola.
    await supabase.from("studio_coda").update({
      stato: "in_attesa", tentativi: voce.tentativi + 1,
      errore: `${r.error} — ${decisione.motivo}`, riprova_dopo: fra, aggiornato_il: ADESSO(),
    }).eq("id", voce.id);
    await supabase.from("studio_coda").update({ riprova_dopo: fra, aggiornato_il: ADESSO() })
      .eq("brand", voce.brand).eq("stato", "in_attesa");
    esito.sospese += 1;
    return;
  }

  await supabase.from("studio_coda").update({
    stato: "in_attesa", tentativi: decisione.tentativo,
    errore: r.error, riprova_dopo: fra, aggiornato_il: ADESSO(),
  }).eq("id", voce.id);
}

async function chiudi(
  id: number, stato: "fatta" | "fallita", motivo: string,
  scena?: { id: number; brand: string; tipo: TipoVoce } | null,
): Promise<void> {
  const sb = getServerSupabase();
  await sb.from("studio_coda")
    .update({ stato, errore: motivo, aggiornato_il: ADESSO() }).eq("id", id);
  // Una voce fallita si legge SULLA SCENA: `studio_coda.errore` lo mostrava
  // solo il log del lotto in corso, e al reload spariva. La scena è l'unico
  // posto che la pagina rilegge sempre — e senza, «Genera tutto» sembrava
  // aver saltato la scena senza una ragione.
  //
  // Con le regole di `dopoFallimento`: prima l'errore si scriveva solo sulle
  // scene in bozza, generazione o errore, quindi un ridoppio arreso su una
  // scena in `ritocco` non lasciava nessun motivo leggibile.
  if (stato === "fallita" && scena) {
    const { data } = await sb.from("studio_scenes").select("id, status, start_image_url, video_url")
      .eq("id", scena.id).eq("brand", scena.brand).maybeSingle();
    const sc = data as { id: number; status: string | null; start_image_url: string | null; video_url: string | null } | null;
    if (!sc) return;
    const lavoro = { kind: scena.tipo === "immagine" ? "image" as const : "video" as const, op: scena.tipo === "lipsync" ? "lipsync" : null };
    await sb.from("studio_scenes").update(dopoFallimento(sc, lavoro, motivo))
      .eq("id", sc.id).eq("brand", scena.brand);
  }
}

// ─────────────────────────────────────────────────────────────
// Rispondere
// ─────────────────────────────────────────────────────────────

export type StatoCoda = {
  in_attesa: number;
  in_riprova: number;
  in_volo: number;
  fatte: number;
  fallite: { scene_id: number; tipo: string; errore: string | null }[];
  /** ISO della prossima ripresa programmata, se la coda sta aspettando */
  prossima_ripresa: string | null;
};

/**
 * Lo stato della coda di un progetto, per la pagina che lo guarda.
 *
 * `da` delimita il LOTTO: senza, le fatte e le fallite dei «Genera tutto»
 * precedenti si sommerebbero a quelle di adesso, e il contatore direbbe
 * «41 avviate» a un batch da nove. Le aperte e il volo sono di suo il
 * presente; la storia va tagliata.
 */
export async function statoCodaProgetto(progettoId: number, da?: string | null): Promise<StatoCoda> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let q = supabase.from("studio_coda")
    .select("scene_id, tipo, stato, errore, riprova_dopo, creato_il")
    .eq("project_id", progettoId).eq("brand", BRAND)
    .order("id", { ascending: false }).limit(300);
  if (da) q = q.gte("creato_il", da);
  const [codaRes, voloRes] = await Promise.all([
    q,
    supabase.from("studio_jobs").select("id")
      .eq("project_id", progettoId).eq("brand", BRAND).in("status", ["queued", "running"]),
  ]);
  const righe = (codaRes.data as { scene_id: number; tipo: string; stato: string; errore: string | null; riprova_dopo: string | null }[]) ?? [];
  const ora = Date.now();
  const inRiprova = righe.filter((r) => r.stato === "in_attesa" && r.riprova_dopo && new Date(r.riprova_dopo).getTime() > ora);
  return {
    in_attesa: righe.filter((r) => r.stato === "in_attesa").length,
    in_riprova: inRiprova.length,
    in_volo: (voloRes.data ?? []).length,
    fatte: righe.filter((r) => r.stato === "fatta" || r.stato === "avviata").length,
    fallite: righe.filter((r) => r.stato === "fallita")
      .slice(0, 10)
      .map((r) => ({ scene_id: r.scene_id, tipo: r.tipo, errore: r.errore })),
    prossima_ripresa: inRiprova.map((r) => new Date(r.riprova_dopo!).toISOString()).sort()[0] ?? null,
  };
}
