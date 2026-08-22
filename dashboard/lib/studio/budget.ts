import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { modoCrediti, saldoCrediti, consumaCrediti } from "@/lib/crediti";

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
  /** in modo «jarvis»: il saldo comprato da noi. null se paga il fornitore direttamente */
  saldo: number | null;
};

export async function leggiBudget(): Promise<Budget> {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const { data } = await supabase.from("v_ai_budget_today").select("*").eq("brand", brand).maybeSingle();
  const b = data as Record<string, unknown> | null;

  // Due vincoli, non uno. Il tetto giornaliero limita la velocità di spesa; il
  // saldo comprato limita il totale. Il residuo vero è il più stretto dei due:
  // un tetto da 25 €/giorno con 3 € di saldo residuo deve fermarsi a 3 €.
  const modo = await modoCrediti(brand);
  const saldo = modo === "jarvis" ? (await saldoCrediti(brand)).saldo : null;
  const residuoGiorno = Number(b?.residuo ?? 0);

  return {
    daily_cap: Number(b?.daily_cap ?? 0),
    autonomous: Boolean(b?.autonomous ?? false),
    prenotato: Number(b?.prenotato ?? 0),
    speso: Number(b?.speso ?? 0),
    residuo: saldo === null ? residuoGiorno : Math.min(residuoGiorno, Math.max(saldo, 0)),
    operazioni_oggi: Number(b?.operazioni_oggi ?? 0),
    saldo,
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
    // Dire QUALE dei due vincoli ha morso: «alza il tetto» a chi ha finito i
    // crediti e' un consiglio che non funziona, e lo scopre riprovando.
    const finitiICrediti = b.saldo !== null && b.saldo < stima;
    return {
      ok: false,
      error: finitiICrediti
        ? `Crediti esauriti: servono ${stima.toFixed(2)} € e ne restano ${Math.max(b.saldo!, 0).toFixed(2)} €. Ricarica da /crediti.`
        : `Budget insufficiente: servono ${stima.toFixed(2)} € e ne restano ${b.residuo.toFixed(2)} € (tetto ${b.daily_cap.toFixed(2)} €/giorno). Alza il tetto in Studio → Motori e budget, o riprova domani.`,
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
 * `reale` è il costo CONFERMATO in euro, e finisce in `actual`. `null`
 * significa «non lo sappiamo», e `actual` resta vuoto.
 *
 * Prima questa funzione riceveva un solo numero e chi chiamava, non avendo il
 * costo vero, gli passava la stima con una nota che lo diceva. Il risultato è
 * che TUTTE le 73 righe con `actual` valorizzato erano prenotazioni ricopiate:
 * un campo che dovrebbe voler dire «confermato dal fornitore» conteneva
 * un'ipotesi, e le pagine che lo sommano — /admin/utilizzo — dichiaravano
 * costi reali che reali non erano. La nota c'era, ma nessuna query la legge.
 *
 * Da qui in poi i due numeri viaggiano separati: `reale` è cosa scriviamo
 * nella storia, `perAddebito` è cosa scaliamo al cliente. Il secondo può
 * ripiegare sulla stima — un cliente che genera va addebitato comunque — il
 * primo no.
 */
export async function consolida(
  spendId: number,
  reale: number | null,
  nota?: string | null,
  perAddebito?: number | null,
): Promise<void> {
  const supabase = getServerSupabase();
  const patch: Record<string, unknown> = {
    actual: reale,
    status: "settled",
    settled_at: new Date().toISOString(),
  };
  if (nota) patch.note = nota;
  await supabase.from("ai_spend").update(patch).eq("id", spendId);

  // Se questo account paga con crediti nostri, la generazione scala il saldo.
  // Qui la stima è ammessa: non addebitare perché il fornitore non ha
  // confermato il costo significherebbe regalare la clip. Il saldo si corregge
  // dopo, con uno storno, che è una riga in più e non una riga cambiata.
  const addebito = perAddebito ?? reale;
  const brand = await brandAttivo();
  if ((await modoCrediti(brand)) === "jarvis" && addebito && addebito > 0) {
    await consumaCrediti({ brand, importo: addebito, spendId, nota: nota ?? undefined });
  }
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
