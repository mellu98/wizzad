import { NextResponse } from "next/server";
import { chiamaClaude } from "@/lib/claude";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds, CONNECTORS, SHOPIFY_SCOPES } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { perimetroChiuso } from "@/lib/perimetro";
import { CONNETTORI_COMMERCE } from "@/lib/moduli";
import { ispeziona, allunga } from "@/lib/adlibrary/token";
import { costruisciQuery, traduciErrore as traduciErroreAdLibrary } from "@/lib/adlibrary/conti";


export const dynamic = "force-dynamic";

// POST { action: 'save', connector, secrets?, config? }
// POST { action: 'verify', connector }


/**
 * Collegare KIE deve dare uno Studio che GENERA, non un catalogo vuoto da
 * compilare a mano: se il brand non ha modelli, si semina il catalogo
 * standard (seed_catalogo_modelli copia il catalogo di piattaforma con
 * TUTTE le colonne — prompt_max compreso). Idempotente: con modelli già
 * presenti non tocca niente, e un errore qui non blocca il salvataggio
 * della chiave — si segnala, non si rompe.
 */
async function semiraCatalogoSeVuoto(): Promise<string | null> {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const { count } = await supabase.from("ai_models")
    .select("id", { count: "exact", head: true }).eq("brand", BRAND);
  if ((count ?? 0) > 0) return null;
  const { error } = await supabase.rpc("seed_catalogo_modelli", { p_brand: BRAND });
  if (error) {
    console.error("[integrations] seed catalogo fallito:", error.message);
    return null;
  }
  const { count: dopo } = await supabase.from("ai_models")
    .select("id", { count: "exact", head: true }).eq("brand", BRAND);
  return `Catalogo modelli attivato: ${dopo ?? 0} motori pronti (immagini e video, coi predefiniti giusti).`;
}

export async function POST(req: Request) {
  let body: {
    action?: string;
    connector?: string;
    secrets?: Record<string, string>;
    config?: Record<string, string>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }

  const { action, connector } = body;
  if (!connector || !CONNECTORS.some((c) => c.id === connector && c.managed)) {
    return NextResponse.json({ error: "Connettore non valido" }, { status: 400 });
  }
  // A perimetro chiuso i connettori commerce (ordini, spesa ads, consegne)
  // non si salvano né si verificano: stessa risposta di uno inesistente.
  if (perimetroChiuso() && CONNETTORI_COMMERCE.has(connector)) {
    return NextResponse.json({ error: "Connettore non valido" }, { status: 400 });
  }

  const supabase = getServerSupabase();

  if (action === "save") {
    // Validazione Shopify: il campo Admin token non deve contenere un client secret
    if (connector === "shopify") {
      const t = body.secrets?.admin_token?.trim();
      if (t && t.startsWith("shpss_")) {
        return NextResponse.json(
          {
            error:
              "Questo è un Client Secret, non un Admin API token. Usa la modalità Client ID + Secret.",
          },
          { status: 400 }
        );
      }
    }

    const esito = await salvaConnettore(connector, body.secrets, body.config);
    if (!esito.ok) return NextResponse.json({ error: esito.error }, { status: 500 });
    // KIE collegato = Studio pronto: il catalogo modelli si semina da solo.
    const seminato = connector === "kie" ? await semiraCatalogoSeVuoto() : null;
    return NextResponse.json({ ok: true, verified: true, ...(seminato ? { nota: seminato } : {}) });
  }

  if (action === "verify") {
    // Se arrivano campi compilati, si salvano PRIMA di verificare: chi incolla
    // la chiave e preme «Verifica» si aspetta che venga usata quella — non un
    // «API key mancante» perché il salvataggio era un passaggio a parte.
    const haSecrets = Object.values(body.secrets ?? {}).some((v) => v && v.trim());
    if (haSecrets || Object.keys(body.config ?? {}).length > 0) {
      const esito = await salvaConnettore(connector, body.secrets, body.config);
      if (!esito.ok) return NextResponse.json({ ok: false, error: `Salvataggio fallito: ${esito.error}` }, { status: 500 });
    }
    const result = await verify(connector);
    // Anche da «Verifica»: chi incolla la chiave KIE e preme verifica deve
    // uscirne con lo Studio pronto, non con un catalogo da compilare.
    let seminato: string | null = null;
    if (connector === "kie" && result.ok) seminato = await semiraCatalogoSeVuoto();
    await supabase
      .from("integration_settings")
      .update({
        last_check_at: new Date().toISOString(),
        last_check_ok: result.ok,
        last_check_detail: result.detail,
      })
      .eq("brand", (await brandAttivo()))
      .eq("connector", connector);
    return NextResponse.json(seminato ? { ...result, detail: `${result.detail} · ${seminato}` } : result);
  }

  return NextResponse.json({ error: "Azione sconosciuta" }, { status: 400 });
}

/**
 * Salvataggio con UPSERT e rilettura di conferma.
 *
 * Il vecchio codice faceva UPDATE ... WHERE connector = X: se la riga non era
 * mai esistita (ElevenLabs non era nemmeno ammesso dal CHECK, fino alla
 * migration 0045), Postgres aggiornava zero righe senza errore, la UI diceva
 * «Salvato» e il database restava vuoto. Un salvataggio è avvenuto solo
 * quando la rilettura lo conferma.
 */
async function salvaConnettore(
  connector: string,
  nuoviSecrets?: Record<string, string>,
  nuovaConfig?: Record<string, string>
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = getServerSupabase();
  // merge non distruttivo: i campi secret vuoti NON sovrascrivono l'esistente
  const { data: existing } = await supabase
    .from("integration_settings")
    .select("secrets, config")
    .eq("brand", (await brandAttivo()))
    .eq("connector", connector)
    .maybeSingle();

  const secrets = { ...((existing?.secrets as Record<string, string>) ?? {}) };
  for (const [k, v] of Object.entries(nuoviSecrets ?? {})) {
    if (v && v.trim()) secrets[k] = v.trim();
  }
  const config = { ...((existing?.config as Record<string, string>) ?? {}), ...(nuovaConfig ?? {}) };

  const { error } = await supabase
    .from("integration_settings")
    .upsert({ brand: (await brandAttivo()), connector, secrets, config, updated_at: new Date().toISOString() }, { onConflict: "brand,connector" });
  if (error) return { ok: false, error: error.message };

  const check = await supabase
    .from("integration_settings")
    .select("connector").eq("brand", (await brandAttivo())).eq("connector", connector).maybeSingle();
  if (!check.data) return { ok: false, error: "scrittura non confermata dalla rilettura" };
  return { ok: true };
}

type VerifyResult = { ok: boolean; detail: string };

async function verify(connector: string): Promise<VerifyResult> {
  try {
    if (connector === "shopify") return await verifyShopify();
    if (connector === "meta") return await verifyMeta();
    if (connector === "widrop") return await verifyWidrop();
    if (connector === "claude") return await verifyClaude();
    if (connector === "kie") return await verifyKie();
    if (connector === "elevenlabs") return await verifyElevenLabs();
    if (connector === "heygen") return await verifyHeygen();
    if (connector === "higgsfield") return await verifyHiggsfield();
    if (connector === "adlibrary") return await verifyAdLibrary();
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
  return { ok: false, detail: "Connettore non supportato" };
}

/**
 * L'Ad Library: la verifica chiama davvero l'archivio.
 *
 * Un token salvato non e' un token che funziona, e qui i modi di fallire sono
 * tre e chiedono tre gesti diversi: il token e' scaduto (si rigenera in dieci
 * secondi), l'app non ha l'accesso all'archivio (documento d'identita', giorni)
 * oppure la query e' sbagliata. Dire «non collegata» a tutti e tre manda a
 * cercare nel posto sbagliato.
 *
 * E prima di provare, il token si **allunga**: quello dell'Explorer dura un
 * paio d'ore, e senza lo scambio l'integrazione muore il giorno dopo essere
 * stata collegata — con un messaggio che sembra un errore di configurazione.
 */
async function verifyAdLibrary(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("adlibrary");
  let token = String(secrets.access_token ?? "").trim();
  const appId = String(config.app_id ?? "").trim();
  const appSecret = String(secrets.app_secret ?? "").trim();
  if (!token) return { ok: false, detail: "Access token mancante." };

  const note: string[] = [];

  // 1. Da token breve a token da 60 giorni, se abbiamo l'app.
  let scadeIl: string | null = null;
  if (appId && appSecret) {
    const lungo = await allunga(token, appId, appSecret);
    if (lungo.ok) {
      if (lungo.cambiato) {
        token = lungo.token;
        note.push("Token allungato a lunga durata.");
        await getServerSupabase().from("integration_settings")
          .update({ secrets: { ...secrets, access_token: token, app_secret: appSecret } })
          .eq("brand", await brandAttivo()).eq("connector", "adlibrary");
      }
      scadeIl = lungo.scade_il;
    } else {
      note.push(`Scambio non riuscito: ${lungo.errore}`);
    }
  } else {
    note.push("Senza App ID e App Secret non si puo' sapere quanto dura il token ne' allungarlo: quello dell'Explorer scade in poche ore.");
  }

  // 2. Cosa dice Meta di questo token.
  const isp = await ispeziona(token, appId, appSecret);
  if (isp.errore && !isp.ok) return { ok: false, detail: `Token rifiutato da Meta: ${isp.errore}` };
  if (isp.scade_il) scadeIl = isp.scade_il;
  if (isp.stato.testo) note.push(isp.stato.testo);

  // 3. La prova vera: una chiamata all'archivio. Una sola ad, un solo paese.
  const q = costruisciQuery({ termini: "sonno", paesi: ["IT"], limite: 1 });
  if (!q.ok) return { ok: false, detail: q.error };
  const url = `https://graph.facebook.com/v21.0/ads_archive?${new URLSearchParams({ ...q.params, access_token: token }).toString()}`;
  try {
    const j = (await (await fetch(url, { cache: "no-store" })).json()) as {
      data?: unknown[]; error?: { message?: string; code?: number };
    };
    if (j.error) {
      const t = traduciErroreAdLibrary(j.error.code ?? null, j.error.message ?? "");
      return { ok: false, detail: `${t.testo} ${t.leva}` };
    }
    // Salviamo la scadenza dove l'interfaccia sa leggerla.
    if (scadeIl) {
      await getServerSupabase().from("integration_settings")
        .update({ config: { ...config, scade_il: scadeIl } })
        .eq("brand", await brandAttivo()).eq("connector", "adlibrary");
    }
    const quante = (j.data ?? []).length;
    return {
      ok: true,
      detail: `Archivio raggiunto (${quante} risultato di prova). ${note.join(" ")}`.trim(),
    };
  } catch (e) {
    return { ok: false, detail: `Archivio non raggiungibile: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function verifyHiggsfield(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("higgsfield");
  const key = String(secrets.api_key ?? "").trim();
  const secret = String(secrets.api_secret ?? "").trim();
  if (!key) return { ok: false, detail: "API key mancante" };
  // Higgsfield non documenta un endpoint di stato account: si verifica che la
  // piattaforma risponda e che le credenziali siano salvate. La prova vera è
  // la prima generazione — e la diagnosi dello Studio la racconta.
  try {
    const base = String(config.base_url ?? "").trim() || "https://platform.higgsfield.ai";
    const res = await fetch(base, { method: "HEAD", headers: { Authorization: `Key ${key}:${secret}` } });
    return {
      ok: res.status < 500,
      detail: `Chiave salvata · piattaforma raggiungibile (HTTP ${res.status}). La conferma definitiva è la prima generazione.`,
    };
  } catch (e) {
    return { ok: false, detail: `Piattaforma non raggiungibile: ${e instanceof Error ? e.message : String(e)}` };
  }
}

function normalizeDomain(d?: string): string {
  return (d ?? "").replace(/^https?:\/\//, "").replace(/\/+$/, "").trim();
}

async function verifyShopify(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("shopify");
  const mode = config.mode === "oauth" ? "oauth" : "legacy";
  const domain = normalizeDomain(config.domain);
  const token = secrets.admin_token;

  // 1. store domain
  if (!domain) return { ok: false, detail: "Store domain mancante." };
  if (!domain.endsWith(".myshopify.com")) {
    return {
      ok: false,
      detail:
        "Store domain errato: usa il dominio .myshopify.com (non il dominio pubblico del negozio).",
    };
  }

  // 2. credenziali/token
  if (!token) {
    if (mode === "oauth") {
      return {
        ok: false,
        detail:
          "Credenziali salvate, ma app non ancora autorizzata. Premi «Connetti Shopify» per completare l'accesso.",
      };
    }
    return { ok: false, detail: "Admin API token mancante." };
  }

  // 3. chiamata Admin API + scope
  let res: Response;
  try {
    res = await fetch(`https://${domain}/admin/api/2025-01/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({
        query:
          "{ shop { name } currentAppInstallation { accessScopes { handle } } }",
      }),
    });
  } catch {
    return { ok: false, detail: "Shopify API non raggiungibile (errore di rete)." };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      detail:
        mode === "oauth"
          ? "Token rifiutato: riautorizza l'app con «Connetti Shopify»."
          : "Token rifiutato: credenziali non valide.",
    };
  }
  if (res.status === 404) {
    return { ok: false, detail: "Store domain errato: negozio non trovato." };
  }
  if (!res.ok) {
    return { ok: false, detail: `Shopify ha risposto HTTP ${res.status}.` };
  }

  const json = await res.json();
  if (json.errors) {
    return {
      ok: false,
      detail: `Errore Shopify: ${JSON.stringify(json.errors).slice(0, 140)}`,
    };
  }

  const name = json.data?.shop?.name ?? "?";
  const scopes: string[] = (
    json.data?.currentAppInstallation?.accessScopes ?? []
  ).map((s: { handle: string }) => s.handle);
  const missing = SHOPIFY_SCOPES.filter((s) => !scopes.includes(s));
  if (missing.length) {
    return {
      ok: false,
      detail: `Scope mancanti: servono ${SHOPIFY_SCOPES.join(", ")} per il backfill ordini (mancano: ${missing.join(", ")}).`,
    };
  }

  return { ok: true, detail: `Connessione attiva — negozio "${name}", scope ok.` };
}

async function verifyMeta(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  const account = config.account_id;
  if (!token) return { ok: false, detail: "Access token mancante" };

  const target = account
    ? `https://graph.facebook.com/v21.0/${account}?fields=name,account_status,currency`
    : `https://graph.facebook.com/v21.0/me?fields=name`;
  const res = await fetch(
    `${target}${target.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`
  );
  const json = await res.json();
  if (json.error) {
    return { ok: false, detail: `Meta: ${json.error.message?.slice(0, 140) ?? "errore"}` };
  }
  if (account) {
    const status = json.account_status === 1 ? "attivo" : `stato ${json.account_status}`;
    return { ok: true, detail: `Account "${json.name}" (${status})` };
  }
  return { ok: true, detail: `Token valido (${json.name ?? "ok"})` };
}

async function verifyWidrop(): Promise<VerifyResult> {
  const { secrets } = await resolveCreds("widrop");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };

  // WiDrop non ha pull API: la connessione è "attiva" quando il webhook
  // riceve eventi. Contiamo gli eventi ricevuti (ultimi 30 giorni).
  // Gli eventi sono del brand: contati senza confine, un brand col webhook
  // mai collegato vedrebbe «attivo» grazie alle consegne di un altro cliente.
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const { count, error } = await supabase
    .from("widrop_events")
    .select("*", { count: "exact", head: true })
    .eq("brand", brand)
    .gte("received_at", since.toISOString());
  if (error) return { ok: false, detail: `Errore lettura eventi: ${error.message}` };

  if (!count) {
    return {
      ok: false,
      detail:
        "Nessun evento ricevuto. Incolla l'URL webhook (in fondo alla card) nel campo «URL Webhook» del pannello WiDrop.",
    };
  }
  const { count: matchedCount } = await supabase
    .from("widrop_events")
    .select("*", { count: "exact", head: true })
    .eq("brand", brand)
    .eq("matched", true)
    .gte("received_at", since.toISOString());
  return {
    ok: true,
    detail: `Webhook attivo: ${count} eventi ricevuti (${matchedCount ?? 0} abbinati) negli ultimi 30 giorni.`,
  };
}

async function verifyClaude(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("claude");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  const model = config.model || "claude-sonnet-5";
  try {
    const json = await chiamaClaude<{ error?: { message?: string }; usage?: { input_tokens?: number; output_tokens?: number } }>({
      fonte: "integrazioni-verifica", apiKey: key,
      body: { model, max_tokens: 8, messages: [{ role: "user", content: "ping" }] },
    });
    if (json.error) {
      return { ok: false, detail: `Claude: ${json.error.message?.slice(0, 140) ?? "errore"}` };
    }
    return { ok: true, detail: `Chiave valida · modello ${model}` };
  } catch (e) {
    return { ok: false, detail: `Rete Claude: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function verifyElevenLabs(): Promise<VerifyResult> {
  const { secrets } = await resolveCreds("elevenlabs");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/user", { headers: { "xi-api-key": key } });
    if (!res.ok) {
      // Il motivo VERO di ElevenLabs, non un «chiave non valida?» tirato a
      // indovinare: 401 invalid_api_key è una chiave che non esiste (spesso
      // perché rigenerata), missing_permissions è una chiave viva ma con gli
      // scope spenti in fase di creazione. Sono rimedi diversi.
      let motivo = "";
      try {
        const err = await res.json() as { detail?: { status?: string; message?: string } | string };
        motivo = typeof err.detail === "string" ? err.detail : (err.detail?.status ?? err.detail?.message ?? "");
      } catch { /* corpo non JSON */ }
      const spiega =
        motivo.includes("api_key_id_used_as_api_key") ? " — quello è l'ID della chiave (l'esadecimale che il pannello mostra sempre), non la chiave. La chiave vera inizia con sk_ e si vede UNA volta sola, alla creazione: creane una nuova e copia l'intera stringa sk_… dal popup."
        : motivo.includes("invalid_api_key") ? " — questa chiave non esiste su ElevenLabs: se l'hai rigenerata, la vecchia è morta. Creane una nuova e incollala qui (con o senza prefisso sk_, va bene com'è)."
        : motivo.includes("missing_permissions") ? " — la chiave esiste ma le mancano i permessi: ricreala abilitando Text to Speech, Voices e Speech to Text."
        : "";
      return { ok: false, detail: `ElevenLabs HTTP ${res.status}${motivo ? ` (${motivo})` : ""}${spiega}` };
    }
    const j = await res.json() as { subscription?: { tier?: string; character_count?: number; character_limit?: number } };
    const sub = j.subscription;
    return { ok: true, detail: sub ? `Piano ${sub.tier} · ${sub.character_count?.toLocaleString("it-IT", { useGrouping: true })}/${sub.character_limit?.toLocaleString("it-IT", { useGrouping: true })} caratteri` : "Chiave valida" };
  } catch (e) {
    return { ok: false, detail: `Rete ElevenLabs: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * HeyGen: la verifica CHIEDE il catalogo degli avatar.
 *
 * Una chiave salvata non è una chiave che funziona, e qui il caso che conta
 * è il terzo: la chiave è buona ma il saldo API è a zero, e allora la prima
 * spina fallisce dopo aver prenotato il budget. Contare gli avatar dice le
 * due cose che servono davvero — la chiave passa, e c'è qualcuno che recita.
 */
async function verifyHeygen(): Promise<VerifyResult> {
  const { avatarHeygen, heygenConfig, stimaSpina } = await import("@/lib/studio/heygen");
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, detail: "Nessuna API key: incollala qui sopra e salva." };
  const r = await avatarHeygen();
  if (!r.ok) return { ok: false, detail: r.error ?? "HeyGen non risponde" };
  if (r.avatar.length === 0) {
    return {
      ok: true,
      detail: "Chiave valida, ma il tuo account non ha nessun avatar: creane uno su HeyGen (o carica una foto) prima di generare una spina.",
    };
  }
  const conto = `${r.avatar.length} avatar (${r.avatar.filter((a) => a.genere === "foto").length} da foto)`;
  // Due prezzi e non uno: fra uno studio avatar e un talking photo ci sono
  // 2,6 volte, e una stima piatta nasconde proprio la scelta che costa.
  const [alMin, alMinFoto] = await Promise.all([stimaSpina(60, "avatar"), stimaSpina(60, "foto")]);
  const prezzo = alMin.euroMinuto == null
    ? "prezzo del credito non a listino: la spina non parte finché non c'è"
    : `${alMin.euroMinuto.toFixed(2)} €/min con uno studio avatar, ${alMinFoto.euroMinuto?.toFixed(2)} €/min da foto (${alMin.fonte})`;
  return {
    ok: true,
    detail: `Chiave valida · ${conto} · ${prezzo}, tetto ${cfg.limiteS}s per render. Il saldo API lo vedi solo su HeyGen: se è a zero, la prima spina fallisce.`,
  };
}

async function verifyKie(): Promise<VerifyResult> {
  const { secrets, config } = await resolveCreds("kie");
  const key = secrets.api_key;
  if (!key) return { ok: false, detail: "API key mancante" };
  // KIE non è ancora usato per generare: la chiave è salvata e pronta.
  // Il monitoraggio consumi vive nella pagina dedicata (tabella ai_usage).
  return { ok: true, detail: `Chiave salvata · base ${config.base_url || "https://api.kie.ai"} (usata al bisogno)` };
}
