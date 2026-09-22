import { getServerSupabase } from "./supabase";
import { brandAttivo, BRAND_DEFAULT } from "@/lib/brand";
import { modelloClaude } from "@/lib/claude-modelli";

// Le credenziali dei connettori sono per-brand: ogni account inserisce le
// proprie, e non vede nemmeno l'esistenza di quelle altrui. La chiave
// primaria della tabella è (brand, connector), e ogni lettura e scrittura
// passa dal brand della sessione.

export const SHOPIFY_SCOPES = ["read_orders", "read_all_orders"];

// Metadati dei connettori: quali campi mostrare/modificare nella pagina
// Integrazioni. `secret: true` = mascherato, mai restituito in chiaro.

export type FieldDef = {
  name: string;
  label: string;
  secret: boolean;
  placeholder?: string;
  where: "secrets" | "config";
};

export type ConnectorDef = {
  id: "shopify" | "meta" | "widrop" | "supabase" | "claude" | "kie" | "higgsfield" | "elevenlabs" | "heygen" | "adlibrary";
  name: string;
  icon: string;
  accent: string;
  blurb: string;
  fields: FieldDef[];
  managed: boolean; // false = solo monitoraggio (Supabase)
};

export const CONNECTORS: ConnectorDef[] = [
  {
    id: "shopify",
    name: "Shopify",
    icon: "🛍",
    accent: "#95bf47",
    blurb: "Ordini in tempo reale (webhook) + backfill storico via Admin API.",
    managed: true,
    fields: [
      { name: "domain", label: "Store domain (.myshopify.com)", secret: false, where: "config", placeholder: "onyxsleepwell.myshopify.com" },
      { name: "admin_token", label: "Admin API token", secret: true, where: "secrets", placeholder: "shpat_…" },
    ],
  },
  {
    id: "meta",
    name: "Meta Ads",
    icon: "📣",
    accent: "#4f7cf0",
    blurb: "Spesa giornaliera dall'Insights API + Conversions API per Track'em.",
    managed: true,
    fields: [
      { name: "account_id", label: "Account ID", secret: false, where: "config", placeholder: "act_…" },
      { name: "access_token", label: "System User token", secret: true, where: "secrets", placeholder: "EAAB…" },
      { name: "pixel_id", label: "Pixel ID (Track'em)", secret: false, where: "config", placeholder: "1234567890" },
      { name: "capi_token", label: "Conversions API token (se diverso)", secret: true, where: "secrets", placeholder: "EAAB… — vuoto = usa il System User token" },
      { name: "capi_test_code", label: "Test event code (solo per il collaudo)", secret: false, where: "config", placeholder: "TEST12345" },
    ],
  },
  {
    id: "widrop",
    name: "WiDrop",
    icon: "📦",
    accent: "#db2777",
    blurb: "Esiti spedizioni COD e giacenze (webhook + API).",
    managed: true,
    fields: [
      { name: "base_url", label: "Base URL API", secret: false, where: "config", placeholder: "https://api.widrop.com" },
      { name: "api_key", label: "API key", secret: true, where: "secrets", placeholder: "…" },
    ],
  },
  {
    id: "claude",
    name: "Claude AI",
    icon: "✦",
    accent: "#d97757",
    blurb: "Analisi dei dati già in piattaforma: chiedi al software cosa sta succedendo.",
    managed: true,
    fields: [
      { name: "api_key", label: "Anthropic API key", secret: true, where: "secrets", placeholder: "sk-ant-…" },
      { name: "model", label: "Modello", secret: false, where: "config", placeholder: "claude-sonnet-5" },
    ],
  },
  {
    id: "kie",
    name: "KIE AI",
    icon: "🎬",
    accent: "#8b5cf6",
    blurb: "Generazione immagini e video per lo Studio. I nomi dei modelli cambiano nel loro market: qui si impostano.",
    managed: true,
    fields: [
      { name: "api_key", label: "KIE API key", secret: true, where: "secrets", placeholder: "…" },
      { name: "model_image", label: "Modello immagini", secret: false, where: "config", placeholder: "google/nano-banana" },
      { name: "model_video", label: "Modello video", secret: false, where: "config", placeholder: "google/veo3-fast" },
      { name: "stima_immagine", label: "Stima costo per immagine (€)", secret: false, where: "config", placeholder: "0.05" },
      { name: "stima_video", label: "Stima costo per video (€)", secret: false, where: "config", placeholder: "0.50" },
      { name: "base_url", label: "Base URL", secret: false, where: "config", placeholder: "https://api.kie.ai" },
    ],
  },
  {
    id: "supabase",
    name: "Supabase",
    icon: "🗄",
    accent: "#3ecf8e",
    blurb: "Database e view P&L. È la spina dorsale: gestito dalle env di deploy.",
    managed: false,
    fields: [],
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    icon: "🎙",
    accent: "#22d3ee",
    blurb: "Voci per le clip dello Studio: catalogo, cloni e trascrizione. Abbonamento flat: non consuma il budget AI a consumo.",
    managed: true,
    fields: [
      { name: "api_key", label: "API key", secret: true, where: "secrets", placeholder: "sk_… oppure esadecimale senza prefisso: incollala com'è" },
      { name: "voice_id", label: "Voce predefinita (voice id)", secret: false, where: "config", placeholder: "vuoto = scegli per progetto" },
      { name: "model_tts", label: "Modello TTS", secret: false, where: "config", placeholder: "eleven_multilingual_v2" },
      { name: "stability", label: "Stabilità 0-1 (vuoto = 0.4, tarata per l'adv)", secret: false, where: "config", placeholder: "0.4" },
      { name: "speed", label: "Velocità 0.5-1.2 (vuoto = 1)", secret: false, where: "config", placeholder: "1" },
    ],
  },
  {
    id: "heygen",
    name: "HeyGen",
    icon: "🗣",
    accent: "#7c5cff",
    blurb: "Un avatar che legge un copione INTERO in un file solo: è la spina dei video lunghi. A consumo, con un saldo sul loro conto — non passa dal pool di piattaforma.",
    managed: true,
    fields: [
      { name: "api_key", label: "API key", secret: true, where: "secrets", placeholder: "la chiave generata da Settings → API" },
      { name: "avatar_id", label: "Avatar predefinito", secret: false, where: "config", placeholder: "vuoto = si sceglie per ogni video" },
      { name: "voice_id", label: "Voce predefinita", secret: false, where: "config", placeholder: "vuoto = si sceglie per ogni video" },
      { name: "euro_al_minuto", label: "€ al minuto di video", secret: false, where: "config", placeholder: "0.5 — serve alla stima prenotata sul tetto PRIMA di partire" },
      { name: "limite_s", label: "Secondi massimi per render", secret: false, where: "config", placeholder: "300 — dipende dal tuo piano: sopra, il copione esce in più spine" },
    ],
  },
  {
    id: "higgsfield",
    name: "Higgsfield",
    icon: "🎭",
    accent: "#ec4899",
    blurb: "Video AI con avatar coerenti. Alternativa/affiancamento a KIE per le clip parlate.",
    managed: true,
    fields: [
      { name: "api_key", label: "API key (va bene anche «id:secret» in un campo solo)", secret: true, where: "secrets", placeholder: "id-della-chiave oppure id:secret" },
      { name: "api_secret", label: "API secret (se ricevuto a parte)", secret: true, where: "secrets", placeholder: "…" },
      { name: "base_url", label: "Base URL API (vuoto = api.higgsfield.ai)", secret: false, where: "config", placeholder: "https://api.higgsfield.ai" },
      { name: "model_video", label: "Modello video", secret: false, where: "config", placeholder: "lascia vuoto per il default" },
      { name: "stima_video", label: "Stima costo per video (€)", secret: false, where: "config", placeholder: "0.50" },
    ],
  },
  {
    id: "adlibrary",
    name: "Meta Ad Library",
    icon: "🔎",
    accent: "#0866ff",
    blurb:
      "L'archivio pubblico delle inserzioni, quello che il DSA obbliga Meta a pubblicare. "
      + "Da qui arriva la cosa che il Brandtracker misura: da quanto tempo un'ad sta girando, "
      + "dichiarato da Meta invece che dedotto guardandola più volte. "
      + "Attenzione: le ads COMMERCIALI l'archivio le espone solo per UE e Regno Unito.",
    managed: true,
    fields: [
      { name: "access_token", label: "Access token utente (dal Graph API Explorer)", secret: true, where: "secrets", placeholder: "EAAG…" },
      // App id e secret non servono a chiamare l'archivio: servono a sapere
      // QUANTO dura il token e ad allungarlo a 60 giorni. Senza, il token
      // dell'Explorer scade in un paio d'ore e l'integrazione sembra rotta il
      // giorno dopo averla collegata.
      { name: "app_id", label: "App ID (per allungare il token a 60 giorni)", secret: false, where: "config", placeholder: "1234567890" },
      { name: "app_secret", label: "App Secret", secret: true, where: "secrets", placeholder: "…" },
      { name: "chiamate_ora", label: "Chiamate all'ora concesse all'app", secret: false, where: "config", placeholder: "200" },
    ],
  },

];

export type SettingRow = {
  connector: string;
  secrets: Record<string, string>;
  config: Record<string, string>;
  last_check_at: string | null;
  last_check_ok: boolean | null;
  last_check_detail: string | null;
  updated_at: string;
};

// Maschera un segreto: mostra solo gli ultimi 4 caratteri.
export function mask(v?: string | null): string {
  if (!v) return "";
  if (v.length <= 4) return "····";
  return "····" + v.slice(-4);
}

export async function getSettings(): Promise<Record<string, SettingRow>> {
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("integration_settings").select("*").eq("brand", (await brandAttivo()));
  if (error) throw error;
  const out: Record<string, SettingRow> = {};
  for (const r of (data ?? []) as SettingRow[]) out[r.connector] = r;
  return out;
}

// Vista "safe" per il browser: niente segreti in chiaro, solo mascherati +
// stato dell'ultimo check.
export type SafeConnector = {
  id: string;
  configured: boolean;
  fields: { name: string; label: string; secret: boolean; where: string; value: string; masked: boolean }[];
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckDetail: string | null;
};

export function toSafe(def: ConnectorDef, row?: SettingRow): SafeConnector {
  const fields = def.fields.map((f) => {
    const raw =
      f.where === "secrets" ? row?.secrets?.[f.name] : row?.config?.[f.name];
    return {
      name: f.name,
      label: f.label,
      secret: f.secret,
      where: f.where,
      value: f.secret ? mask(raw) : raw ?? "",
      masked: f.secret,
    };
  });
  // configurato = tutti i campi secret hanno un valore
  const configured = def.fields
    .filter((f) => f.secret)
    .every((f) => Boolean(row?.secrets?.[f.name]));
  return {
    id: def.id,
    configured,
    fields,
    lastCheckAt: row?.last_check_at ?? null,
    lastCheckOk: row?.last_check_ok ?? null,
    lastCheckDetail: row?.last_check_detail ?? null,
  };
}

// Vista "safe" della card Shopify: mode + valori mascherati per il browser.
export type ShopifySafe = {
  mode: "legacy" | "oauth";
  domain: string;
  clientId: string;
  adminTokenMasked: string;
  clientSecretMasked: string;
  hasToken: boolean;
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckDetail: string | null;
};

export function toShopifySafe(row?: SettingRow): ShopifySafe {
  const mode = row?.config?.mode === "oauth" ? "oauth" : "legacy";
  return {
    mode,
    domain: row?.config?.domain ?? "",
    clientId: row?.config?.client_id ?? "",
    adminTokenMasked: mask(row?.secrets?.admin_token),
    clientSecretMasked: mask(row?.secrets?.client_secret),
    hasToken: Boolean(row?.secrets?.admin_token),
    lastCheckAt: row?.last_check_at ?? null,
    lastCheckOk: row?.last_check_ok ?? null,
    lastCheckDetail: row?.last_check_detail ?? null,
  };
}

// Risolve un segreto/config effettivo per un connettore: preferisce il DB
// (gestito dalla UI), poi ricade sulle env. Usato dal verify.
export async function resolveCreds(connector: string): Promise<{
  secrets: Record<string, string>;
  config: Record<string, string>;
}> {
  const settings = await getSettings();
  const row = settings[connector];
  const secrets = { ...(row?.secrets ?? {}) };
  const config = { ...(row?.config ?? {}) };

  if (connector === "claude") {
    // Preferisci la chiave Claude ATTIVA (claude_keys); fallback su integration_settings.
    const supabase = getServerSupabase();
    const { data } = await supabase.from("claude_keys").select("api_key, model, name").eq("brand", (await brandAttivo())).eq("is_active", true).maybeSingle();
    const k = data as { api_key: string; model: string; name: string } | null;
    if (k?.api_key) { secrets.api_key = k.api_key; config.model = k.model || config.model || ""; }

    // Il modello si normalizza QUI, una volta, perché di là ci sono una
    // dozzina di `config.model || "claude-sonnet-5"` e basta che uno resti
    // indietro. Il campo lo compila una persona in una casella di testo:
    // «opus-5» era salvato davvero, e ogni chiamata di quel brand finiva in
    // un rifiuto del provider — un errore che nessun typecheck vede, perché
    // sta in tabella.
    const scelto = modelloClaude(config.model);
    if (scelto.come !== "esatto" && scelto.scritto) {
      console.warn(`[claude] modello «${scelto.scritto}» non è un id valido: uso ${scelto.id}`);
    }
    config.model = scelto.id;
  }

  // Le variabili d'ambiente sono la riserva del brand di piattaforma, e solo
  // sua. Prima erano la riserva di chiunque: un cliente senza credenziali
  // proprie sarebbe finito a leggere lo store e l'account pubblicitario del
  // proprietario del software — la peggior specie di buco, perché sembra che
  // «funzioni già».
  if ((await brandAttivo()) === BRAND_DEFAULT) {
    if (connector === "shopify") {
      config.domain ||= process.env.SHOPIFY_STORE_DOMAIN ?? "";
      secrets.admin_token ||= process.env.SHOPIFY_ADMIN_TOKEN ?? "";
    } else if (connector === "meta") {
      config.account_id ||= process.env.META_ACCOUNT_ID ?? "";
      secrets.access_token ||= process.env.META_ACCESS_TOKEN ?? "";
    }
  }

  // ── Il pool: le uniche credenziali che si prestano, e solo perché pagate ──
  //
  // Un account in modo `jarvis` ha comprato generazione da noi: le sue clip
  // devono girare sul NOSTRO account del fornitore, altrimenti ha pagato un
  // saldo che non può spendere.
  //
  // Il prestito è volutamente stretto e vale solo per i due motori generativi.
  // Shopify, Meta e WiDrop restano fuori per sempre: quelli sono i dati di
  // un'azienda, non un servizio che si compra. Prestarli sarebbe la stessa
  // falla di prima con una scusa nuova.
  // L'Ad Library e' la terza categoria, e non va confusa con nessuna delle due
  // sopra. Il connettore `meta` tiene il token dell'account pubblicitario DEL
  // CLIENTE — dati privati di un'azienda, mai condivisibili. Questo tiene il
  // token della NOSTRA app verso un archivio che il DSA obbliga Meta a
  // pubblicare: non contiene dati privati di nessuno, e la verifica
  // d'identita' che serve per ottenerlo e' sulla nostra societa', non sul
  // tenant. Per questo si presta a tutti, senza la condizione dei crediti.
  if (connector === "adlibrary" && !secrets.access_token) {
    const { data: pub } = await getServerSupabase().from("integration_settings")
      .select("secrets, config").eq("brand", BRAND_DEFAULT).eq("connector", "adlibrary").maybeSingle();
    const p = pub as { secrets: Record<string, string>; config: Record<string, string> } | null;
    if (p?.secrets?.access_token) {
      secrets.access_token = p.secrets.access_token;
      // Anche l'app: senza app id e secret non si puo' chiedere a Meta quanto
      // dura il token prestato, e la scadenza tornerebbe «sconosciuta» a tutti
      // i brand tranne quello di piattaforma.
      secrets.app_secret ||= p.secrets?.app_secret ?? "";
      config.app_id ||= p.config?.app_id ?? "";
      config.scade_il ||= p.config?.scade_il ?? "";
      config.chiamate_ora ||= p.config?.chiamate_ora ?? "";
    }
  }

  const MOTORI_A_POOL = ["kie", "higgsfield"];
  if (MOTORI_A_POOL.includes(connector) && !secrets.api_key) {
    const brand = await brandAttivo();
    const supabase = getServerSupabase();
    const { data: acc } = await supabase.from("accounts")
      .select("crediti_modo").eq("brand", brand).maybeSingle();
    if ((acc as { crediti_modo: string } | null)?.crediti_modo === "jarvis") {
      const { data: pool } = await supabase.from("integration_settings")
        .select("secrets, config").eq("brand", BRAND_DEFAULT).eq("connector", connector).maybeSingle();
      const p = pool as { secrets: Record<string, string>; config: Record<string, string> } | null;
      if (p?.secrets?.api_key) {
        Object.assign(secrets, p.secrets);
        // La configurazione del pool NON sovrascrive quella del cliente: il
        // suo tetto e i suoi modelli restano i suoi.
        for (const [k, v] of Object.entries(p.config ?? {})) config[k] ||= v;
      }
    }
  }

  return { secrets, config };
}
