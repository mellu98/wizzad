import "server-only";
import { pianoSuperiore, type PianoRiga, type Suggerimento } from "@/lib/piani-upgrade";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { modoCrediti, saldoCrediti, consumaCrediti } from "@/lib/crediti";
import { utenteCorrente } from "@/lib/auth";
import { perche as perchePool, type Morde } from "@/lib/crediti-prezzo";

// Il contatore del budget AI. Non conta quello che è stato speso: PRENOTA
// prima di spendere.
//
// È la differenza fra un tetto vero e un tetto decorativo. Un video da 2 € non
// deve poter partire se restano 80 centesimi, e scoprirlo a generazione finita
// non serve a niente.


export type Budget = {
  /** il tetto sulla settimana del ciclo del brand */
  weekly_cap: number;
  autonomous: boolean;
  prenotato: number;
  speso: number;
  residuo: number;
  operazioni: number;
  /** in modo «jarvis»: il saldo comprato da noi. null se paga il fornitore direttamente */
  saldo: number | null;
  /** quale dei due vincoli sta mordendo: il tetto o i crediti */
  morde: Morde;
  /** il primo giorno della settimana in corso */
  inizio: string | null;
  /** la finestra e' ancorata al ciclo del cliente, o scorre sugli ultimi 7 giorni? */
  ancorata: boolean;
  /** quanto della quota erogata dal rubinetto e' ancora nel pool */
  poolErogato: number;
};

export async function leggiBudget(): Promise<Budget> {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();

  // Una view sola, e non e' un dettaglio: il tetto della settimana e il pool
  // erogato dal rubinetto sono la stessa cosa vista da due lati, e tenerli in
  // due letture diverse produceva il caso in cui il tetto dice si' e il saldo
  // dice no, con due messaggi che si contraddicono.
  const { data } = await supabase.from("v_pool_settimana").select("*").eq("brand", brand).maybeSingle();
  const b = data as Record<string, unknown> | null;

  const modo = await modoCrediti(brand);
  return {
    weekly_cap: Number(b?.weekly_cap ?? 0),
    autonomous: Boolean(b?.autonomous ?? false),
    prenotato: Number(b?.prenotato ?? 0),
    speso: Number(b?.speso ?? 0),
    residuo: Number(b?.residuo ?? 0),
    operazioni: Number(b?.operazioni ?? 0),
    saldo: modo === "jarvis" ? Number(b?.saldo ?? 0) : null,
    morde: (b?.morde === "saldo" ? "saldo" : "tetto") as Morde,
    inizio: (b?.inizio as string | null) ?? null,
    ancorata: Boolean(b?.ancorata ?? false),
    poolErogato: Number(b?.pool_erogato ?? 0),
  };
}

/**
 * Chi sta generando.
 *
 * Un account con tre persone dentro vedeva un totale e nessun nome: «chi ha
 * bruciato il pool gioved&igrave;» non era una domanda con una risposta. Le spese di
 * sistema (cron, coda) restano senza attore, e la view le dichiara come tali
 * invece di attribuirle a qualcuno.
 */
async function attoreCorrente(): Promise<string | null> {
  try {
    const u = await utenteCorrente();
    return (u?.email ?? "").trim() || null;
  } catch {
    return null;
  }
}

/** Il piano pubblico che alza il tetto rispetto a quello del brand, se esiste. */
async function suggerimentoPiano(): Promise<Suggerimento | null> {
  try {
    const supabase = getServerSupabase();
    const brand = await brandAttivo();
    const [acc, piani] = await Promise.all([
      supabase.from("accounts").select("plan").eq("brand", brand).maybeSingle(),
      supabase.from("billing_plans").select("slug, nome, prezzo_mese, tetto_ai, attivo, pubblico, gratuito"),
    ]);
    return pianoSuperiore(
      ((piani.data as PianoRiga[] | null) ?? []).map((p) => ({ ...p, prezzo_mese: Number(p.prezzo_mese), tetto_ai: p.tetto_ai == null ? null : Number(p.tetto_ai) })),
      (acc.data as { plan: string | null } | null)?.plan,
    );
  } catch { return null; }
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
  if (b.weekly_cap <= 0) {
    return {
      ok: false,
      error: "Tetto AI settimanale a zero: nessuna generazione può partire. Impostalo in Studio → Motori e budget (/studio/motori).",
      residuo: 0, richiesto: stima,
    };
  }
  if (stima > b.residuo) {
    // Quale dei due vincoli ha morso, e dove si sistema: «alza il tetto» a chi
    // ha finito i crediti è un consiglio che non funziona, e lo scopre
    // riprovando. Il messaggio lo compone `crediti-prezzo.ts`, che è puro.
    const m = perchePool(b.morde, b.residuo, stima);
    // Se a mordere è il tetto del PIANO, la leva vera è il piano sopra — e
    // va detto coi numeri (lib/piani-upgrade.ts), o resta un vicolo cieco.
    const su = b.morde === "tetto" ? await suggerimentoPiano() : null;
    return { ok: false, error: `${m.testo} (${m.dove})${su ? ` ${su.testo}` : ""}`, residuo: b.residuo, richiesto: stima };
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
    attore: await attoreCorrente(),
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
