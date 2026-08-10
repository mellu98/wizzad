import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// Il contatore del budget AI. Non conta quello che è stato speso: PRENOTA
// prima di spendere.
//
// È la differenza fra un tetto vero e un tetto decorativo. Un video da 2 € non
// deve poter partire se restano 80 centesimi, e scoprirlo a generazione finita
// non serve a niente.


export type Budget = {
  daily_cap: number;
  autonomous: boolean;
  prenotato: number;
  speso: number;
  residuo: number;
  operazioni_oggi: number;
};

export async function leggiBudget(): Promise<Budget> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("v_ai_budget_today").select("*").eq("brand", (await brandAttivo())).maybeSingle();
  const b = data as Record<string, unknown> | null;
  return {
    daily_cap: Number(b?.daily_cap ?? 0),
    autonomous: Boolean(b?.autonomous ?? false),
    prenotato: Number(b?.prenotato ?? 0),
    speso: Number(b?.speso ?? 0),
    residuo: Number(b?.residuo ?? 0),
    operazioni_oggi: Number(b?.operazioni_oggi ?? 0),
  };
}

export type Prenotazione =
  | { ok: true; spendId: number; residuoDopo: number }
  | { ok: false; error: string; residuo: number; richiesto: number };

/**
 * Prenota `stima` euro per un'operazione. Se il residuo di oggi non basta,
 * NON prenota e dice quanto manca: il chiamante non deve poter procedere lo
 * stesso.
 */
export async function prenota(
  stima: number,
  meta: { provider: string; kind: string; ref?: string; note?: string; modelRef?: number | null; projectId?: number | null }
): Promise<Prenotazione> {
  const supabase = getServerSupabase();
  const b = await leggiBudget();

  // Gli errori del budget dicono anche DOVE si sistema: un messaggio che
  // blocca senza indicare la leva è un vicolo cieco.
  if (b.daily_cap <= 0) {
    return {
      ok: false,
      error: "Budget AI giornaliero a zero: nessuna generazione può partire. Impostalo in Studio → Motori e budget (/studio/motori).",
      residuo: 0, richiesto: stima,
    };
  }
  if (stima > b.residuo) {
    return {
      ok: false,
      error: `Budget insufficiente: servono ${stima.toFixed(2)} € e ne restano ${b.residuo.toFixed(2)} € (tetto ${b.daily_cap.toFixed(2)} €/giorno). Alza il tetto in Studio → Motori e budget, o riprova domani.`,
      residuo: b.residuo,
      richiesto: stima,
    };
  }

  // Il tetto del singolo motore, se dichiarato nel catalogo: un modello caro
  // può avere il suo rubinetto senza toccare quello globale. La spesa di oggi
  // viene dalla view, mai ricalcolata a mano qui.
  if (meta.modelRef) {
    const { data: mv } = await supabase.from("v_ai_model_spend_today")
      .select("daily_cap, prenotato, speso, label")
      .eq("model_ref", meta.modelRef).eq("brand", (await brandAttivo())).maybeSingle();
    const m = mv as { daily_cap: number | null; prenotato: number; speso: number; label: string } | null;
    if (m?.daily_cap != null) {
      const residuoModello = Number(m.daily_cap) - Number(m.prenotato) - Number(m.speso);
      if (stima > residuoModello) {
        return {
          ok: false,
          error: `Tetto del motore «${m.label}» esaurito per oggi: servono ${stima.toFixed(2)} € e ne restano ${Math.max(residuoModello, 0).toFixed(2)} € su ${Number(m.daily_cap).toFixed(2)} €/giorno. Alza il suo tetto in Studio → Motori, scegli un altro motore, o riprova domani.`,
          residuo: Math.max(residuoModello, 0), richiesto: stima,
        };
      }
    }
  }

  const { data, error } = await supabase.from("ai_spend").insert({
    brand: (await brandAttivo()),
    provider: meta.provider,
    kind: meta.kind,
    ref: meta.ref ?? null,
    model_ref: meta.modelRef ?? null,
    project_id: meta.projectId ?? null,
    reserved: stima,
    status: "reserved",
    note: meta.note ?? null,
  }).select("id").single();
  if (error) return { ok: false, error: error.message, residuo: b.residuo, richiesto: stima };

  return { ok: true, spendId: (data as { id: number }).id, residuoDopo: b.residuo - stima };
}

/**
 * Il job è andato a buon fine: la prenotazione diventa spesa reale.
 *
 * `costoReale` deve essere in EURO. Quando il provider risponde in una sua
 * unità (i crediti di KIE) chi chiama consolida la stima e passa la `nota` che
 * lo dichiara: meglio una stima dichiarata che un numero in crediti che finge
 * di essere euro.
 */
export async function consolida(spendId: number, costoReale: number | null, nota?: string | null): Promise<void> {
  const supabase = getServerSupabase();
  const patch: Record<string, unknown> = {
    actual: costoReale,
    status: "settled",
    settled_at: new Date().toISOString(),
  };
  if (nota) patch.note = nota;
  await supabase.from("ai_spend").update(patch).eq("id", spendId);
}

/** Il job è fallito: un errore non deve consumare il tetto. */
export async function rilascia(spendId: number, motivo?: string): Promise<void> {
  const supabase = getServerSupabase();
  await supabase.from("ai_spend").update({
    actual: 0,
    status: "released",
    settled_at: new Date().toISOString(),
    note: motivo ?? null,
  }).eq("id", spendId);
}
