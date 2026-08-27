import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Il registro di cosa è successo.
//
// Le run degli agenti si vedevano già; quello che mancava è la traccia delle
// persone: chi è entrato, chi ha cambiato brand, chi ha toccato un account.
// Senza, «cosa ha fatto questo cliente» resta una supposizione.
//
// Due regole ferme:
//
// 1. **Non registra segreti.** Nel dettaglio finiscono nomi di campi e valori
//    non sensibili. Mai password, token, chiavi — nemmeno troncati.
// 2. **Non fa fallire l'azione.** Se il registro non scrive, l'operazione
//    dell'utente va avanti lo stesso: un audit rotto non deve diventare un
//    servizio rotto. L'errore resta nei log del server.

export type Azione =
  | "accesso"
  | "accesso_negato"
  | "uscita"
  | "brand_cambiato"
  | "brand_negato"
  | "account_modificato"
  | "account_sospeso"
  | "account_riattivato"
  | "limite_cambiato"
  | "pagamento_aggiornato"
  | "membro_aggiunto"
  | "membro_rimosso"
  | "account_creato"
  | "membro_password"
  | "membro_email"
  | "mercato_scritto"
  | "impostazione_cambiata"
  | "statiche_lotto"
  | "abbonamento_cambiato"
  | "ruota_girata"
  | "account_fuso"
  | "crediti_checkout"
  | "crediti_richiesta"
  | "crediti_evasa"
  | "crediti_erogati"
  // Le procedure del team: dare accesso a documenti aziendali apre una porta,
  // e le porte che si aprono restano scritte.
  | "kb_invito"
  | "kb_revoca"
  // L'accesso di un coach al delivery: apre una porta su clienti veri.
  | "coach_acceso"
  | "coach_spento";

export type VoceAudit = {
  brand?: string | null;
  attore?: string | null;
  ruolo?: string | null;
  azione: Azione;
  oggetto?: string | null;
  esito?: "ok" | "negato" | "errore";
  dettaglio?: Record<string, unknown> | null;
  ip?: string | null;
};

/** Chiavi che non entrano nel registro nemmeno per sbaglio. */
const VIETATE = /password|token|secret|key|apikey|authorization|cookie/i;

function ripulisci(d: Record<string, unknown> | null | undefined) {
  if (!d) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (VIETATE.test(k)) { out[k] = "[omesso]"; continue; }
    out[k] = typeof v === "string" && v.length > 300 ? v.slice(0, 300) + "…" : v;
  }
  return out;
}

export async function registra(v: VoceAudit): Promise<void> {
  try {
    const supabase = getServerSupabase();
    await supabase.from("audit_log").insert({
      brand: v.brand ?? null,
      attore: v.attore ?? "sistema",
      ruolo: v.ruolo ?? null,
      azione: v.azione,
      oggetto: v.oggetto ?? null,
      esito: v.esito ?? "ok",
      dettaglio: ripulisci(v.dettaglio),
      ip: v.ip ?? null,
    });
  } catch (e) {
    // Volutamente silenzioso verso l'utente: il registro non è il servizio.
    console.error("[audit] non registrato:", (e as Error).message);
  }
}

/** L'IP di chi chiama, per quanto un IP dietro proxy valga. */
export function ipDi(req: Request): string | null {
  const h = req.headers;
  return (
    h.get("x-vercel-forwarded-for") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}
