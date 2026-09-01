import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// I crediti venduti da noi.
//
// Il saldo non è una colonna: si somma dal libro mastro. Un saldo scritto in
// tabella diverge al primo aggiornamento perso, e su un saldo che il cliente
// ha pagato divergere significa dovergli dei soldi o rubarglieli.
//
// Due modi, e cambiano chi paga la generazione:
//
//   kie_diretto → il cliente mette la sua chiave KIE. Paga lui il fornitore,
//                 noi non tocchiamo quei soldi e il suo saldo non esiste.
//   jarvis      → il cliente compra crediti da noi. Le generazioni girano sul
//                 nostro pool e scalano il suo saldo.

export type Modo = "kie_diretto" | "jarvis";

export async function modoCrediti(brand?: string | null): Promise<Modo> {
  try {
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("accounts").select("crediti_modo").eq("brand", b).maybeSingle();
    return (data as { crediti_modo: string } | null)?.crediti_modo === "jarvis" ? "jarvis" : "kie_diretto";
  } catch {
    // In dubbio si sceglie il modo che NON tocca il nostro pool: sbagliare da
    // questa parte costa una generazione rifiutata, dall'altra costa soldi.
    return "kie_diretto";
  }
}

export type Saldo = { accreditato: number; consumato: number; saldo: number };

export async function saldoCrediti(brand?: string | null): Promise<Saldo> {
  try {
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("v_credit_saldo").select("*").eq("brand", b).maybeSingle();
    const r = data as Record<string, unknown> | null;
    return {
      accreditato: Number(r?.accreditato ?? 0),
      consumato: Number(r?.consumato ?? 0),
      saldo: Number(r?.saldo ?? 0),
    };
  } catch {
    return { accreditato: 0, consumato: 0, saldo: 0 };
  }
}

/** Accredita valore generativo. Torna il saldo dopo, riletto. */
export async function accredita(args: {
  brand: string; importo: number; tipo: "acquisto" | "bonus" | "premio" | "rimborso" | "correzione";
  orderId?: number | null; nota?: string; attore?: string | null;
}): Promise<{ ok: boolean; saldo: number; error?: string }> {
  if (!(args.importo > 0)) return { ok: false, saldo: 0, error: "importo non positivo" };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: args.tipo, importo_eur: args.importo,
    order_id: args.orderId ?? null, nota: args.nota ?? null, attore: args.attore ?? null,
  });
  if (error) return { ok: false, saldo: 0, error: error.message };
  const s = await saldoCrediti(args.brand);
  return { ok: true, saldo: s.saldo };
}

/**
 * Toglie valore dal conto di un cliente.
 *
 * È un accredito negativo, non una cancellazione: la riga di prima resta dove
 * sta. Cancellarla toglierebbe la prova che quei soldi sono passati — e la
 * somma tornerebbe uguale, ma nessuno saprebbe più perché.
 *
 * Non serve un motivo obbligatorio per legge, serve perché fra sei mesi
 * l'unica spiegazione di un saldo più basso sarà quella nota.
 */
export async function storna(args: {
  brand: string; importo: number; tipo: "acquisto" | "bonus" | "premio" | "rimborso" | "correzione";
  nota?: string; attore?: string | null;
}): Promise<{ ok: boolean; saldo: number; error?: string }> {
  if (!(args.importo > 0)) return { ok: false, saldo: 0, error: "importo non positivo" };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: args.tipo, importo_eur: -Math.abs(args.importo),
    nota: args.nota ?? "storno manuale", attore: args.attore ?? null,
  });
  if (error) return { ok: false, saldo: 0, error: error.message };
  const s = await saldoCrediti(args.brand);
  return { ok: true, saldo: s.saldo };
}

/**
 * Scala il saldo per una generazione.
 *
 * `spendId` è la chiave di idempotenza, garantita da un indice unico: il
 * polling dei job può rileggere lo stesso job più volte, e senza quel vincolo
 * una clip verrebbe pagata due volte dal cliente.
 *
 * Un doppio inserimento non è un errore da propagare: è la prova che il
 * vincolo ha funzionato.
 */
export async function consumaCrediti(args: {
  brand: string; importo: number; spendId: number; nota?: string;
}): Promise<{ ok: boolean; gia?: boolean; error?: string }> {
  if (!(args.importo > 0)) return { ok: true };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: "consumo", importo_eur: -Math.abs(args.importo),
    spend_id: args.spendId, nota: args.nota ?? null,
  });
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) return { ok: true, gia: true };
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function movimenti(brand: string, limite = 60) {
  const { data } = await getServerSupabase()
    .from("credit_ledger")
    .select("id, tipo, importo_eur, nota, creato_il")
    .eq("brand", brand).order("id", { ascending: false }).limit(limite);
  return ((data as { id: number; tipo: string; importo_eur: number; nota: string | null; creato_il: string }[]) ?? []);
}

/** Il listino: quanto costa e quanto vale ogni pacchetto. */
export async function listinoPacchetti() {
  const { data } = await getServerSupabase()
    .from("credit_packs").select("*").eq("attivo", true).order("sort");
  return ((data as Record<string, unknown>[]) ?? []).map((p) => ({
    slug: String(p.slug), nome: String(p.nome), descrizione: (p.descrizione as string) ?? null,
    prezzo: Number(p.prezzo_eur), valore: Number(p.valore_eur),
    whop: (p.whop_plan_id as string) ?? null,
    // Il regalo dichiarato: quanto valore in più rispetto a quanto paghi.
    bonus: Number(p.valore_eur) - Number(p.prezzo_eur),
  }));
}

// ─────────────────────────────────────────────────────────────
// L'intento di comprare
// ─────────────────────────────────────────────────────────────

/**
 * Il cliente sta per andare su Whop: si scrive PRIMA di mandarlo via.
 *
 * Senza questa riga, un checkout che non si chiude non lascia niente — e dalla
 * plancia non si distingue «nessuno ha provato a comprare» da «tutti ci hanno
 * provato e il pagamento è rotto». Sono due problemi diversi con la stessa
 * faccia, e uno dei due costa tutto il fatturato.
 *
 * Il riferimento viaggia nell'URL: se Whop ce lo rimanda, il pagamento si
 * aggancia a questo intento per PROVA; se non lo rimanda, resta l'ipotesi
 * (stesso brand, stesso pacchetto, poco prima) — dichiarata come tale.
 */
export async function apriIntento(args: {
  brand: string; packSlug: string; email?: string | null;
}): Promise<{ ok: boolean; riferimento?: string; url?: string | null; error?: string }> {
  const supabase = getServerSupabase();
  const { data: pack } = await supabase.from("credit_packs")
    .select("slug, nome, prezzo_eur, valore_eur, whop_plan_id, attivo")
    .eq("slug", args.packSlug).maybeSingle();
  const p = pack as { slug: string; prezzo_eur: number; valore_eur: number; whop_plan_id: string | null; attivo: boolean } | null;
  if (!p || !p.attivo) return { ok: false, error: "Pacchetto inesistente o non più in vendita." };

  const riferimento = `jv-${args.brand}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const { error } = await supabase.from("credit_orders").insert({
    brand: args.brand, pack_slug: p.slug,
    prezzo_eur: p.prezzo_eur, valore_eur: p.valore_eur,
    provider: "whop", provider_ref: riferimento, riferimento,
    stato: "iniziato", aperto_da: args.email ?? null,
  });
  if (error) return { ok: false, error: error.message };

  // Senza prodotto collegato non si manda il cliente su una pagina che non
  // esiste: l'intento resta scritto — così si vede che ci ha provato — e la
  // pagina dice cosa fare invece di aprire un link rotto.
  const url = p.whop_plan_id
    ? `https://whop.com/checkout/${p.whop_plan_id}?rif=${encodeURIComponent(riferimento)}`
    : null;
  return { ok: true, riferimento, url };
}

/** Chiude un intento quando il pagamento arriva, dicendo COME è stato agganciato. */
export async function chiudiIntento(id: number, come: "riferimento" | "ipotesi"): Promise<void> {
  await getServerSupabase().from("credit_orders")
    .update({ stato: "pagato", chiuso_come: come, chiuso_il: new Date().toISOString() })
    .eq("id", id).eq("stato", "iniziato");
}

/** Gli intenti ancora aperti di un brand: servono ad agganciare un pagamento. */
export async function intentiAperti(brand: string, limite = 20) {
  const { data } = await getServerSupabase().from("credit_orders")
    .select("id, brand, pack_slug, riferimento, creato_il")
    .eq("brand", brand).eq("stato", "iniziato")
    .order("creato_il", { ascending: false }).limit(limite);
  return ((data as { id: number; brand: string; pack_slug: string; riferimento: string | null; creato_il: string }[]) ?? []);
}

// ─────────────────────────────────────────────────────────────
// Le richieste che decide il CEO
// ─────────────────────────────────────────────────────────────

export type TipoRichiesta = "passa_a_jarvis" | "torna_a_chiave" | "ricarica_manuale";

/**
 * Il cliente chiede qualcosa che non può darsi da solo.
 *
 * Cambiare il modo di pagamento sposta CHI paga il fornitore: è una decisione
 * commerciale, non una spunta. Ma una richiesta che finisce in una email non
 * è tracciata da nessuna parte, e chi la manda non sa nemmeno se è arrivata.
 *
 * Premere due volte non produce due righe: l'indice unico sulle aperte lo
 * impedisce, e la seconda pressione risponde «c'è già» invece di errore — dal
 * punto di vista di chi preme il risultato è lo stesso, ed è quello che conta.
 */
export async function richiedi(args: {
  brand: string; tipo: TipoRichiesta; nota?: string | null; email?: string | null;
}): Promise<{ ok: boolean; gia?: boolean; error?: string }> {
  const { error } = await getServerSupabase().from("crediti_richieste").insert({
    brand: args.brand, tipo: args.tipo,
    nota: args.nota ? String(args.nota).slice(0, 600) : null,
    chiesto_da: args.email ?? null,
  });
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) return { ok: true, gia: true };
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** Le richieste aperte di questo brand: la pagina deve dire che è già partita. */
export async function richiesteAperte(brand: string) {
  const { data } = await getServerSupabase().from("crediti_richieste")
    .select("id, tipo, nota, chiesto_il").eq("brand", brand).eq("stato", "aperta");
  return ((data as { id: number; tipo: string; nota: string | null; chiesto_il: string }[]) ?? []);
}

// ─────────────────────────────────────────────────────────────
// Cosa compra un euro, davvero
// ─────────────────────────────────────────────────────────────

/**
 * I costi MISURATI per tipo di output, con quanti campioni li reggono.
 *
 * Serve a tradurre «50 € di generazione» in «≈ 68 clip da 6-10s», che è
 * l'unica forma in cui quel numero aiuta a decidere. Viene da
 * `v_costo_output`, cioè da generazioni vere: il giorno in cui il fornitore
 * alza i prezzi il numero scende da solo, invece di restare una promessa
 * scritta a mano da qualche parte.
 *
 * La vista aggrega per tipo e modello, senza colonna `brand`: il costo di una
 * clip è una proprietà del modello e della durata, non del cliente, ed è lo
 * stesso per tutti. Qui non passa nessun dato di nessun tenant.
 */
export async function costiMisurati(): Promise<{ tipo: string; mediano: number | null; campioni: number }[]> {
  const { data } = await getServerSupabase()
    .from("v_costo_output").select("tipo_output, costo_mediano, riuscite");
  const per = new Map<string, { somma: number; campioni: number }>();
  for (const r of ((data as { tipo_output: string; costo_mediano: number | null; riuscite: number }[]) ?? [])) {
    if (r.costo_mediano == null || !(r.riuscite > 0)) continue;
    // Piu' modelli per lo stesso tipo: si pesa sui campioni, cosi' un motore
    // usato due volte non sposta il numero come quello usato novanta.
    const p = per.get(r.tipo_output) ?? { somma: 0, campioni: 0 };
    p.somma += Number(r.costo_mediano) * r.riuscite;
    p.campioni += r.riuscite;
    per.set(r.tipo_output, p);
  }
  return [...per.entries()].map(([tipo, v]) => ({
    tipo, mediano: v.campioni > 0 ? v.somma / v.campioni : null, campioni: v.campioni,
  }));
}

/** Quanto ha consumato questo brand negli ultimi `giorni`, per calcolare il ritmo. */
export async function consumoRecente(brand: string, giorni = 14): Promise<number> {
  const da = new Date(Date.now() - giorni * 86_400_000).toISOString();
  const { data } = await getServerSupabase().from("credit_ledger")
    .select("importo_eur").eq("brand", brand).eq("tipo", "consumo").gte("creato_il", da);
  return ((data as { importo_eur: number }[]) ?? [])
    .reduce((s, r) => s + Math.abs(Number(r.importo_eur ?? 0)), 0);
}

// ─────────────────────────────────────────────────────────────
// Chi ha speso, dentro l'account
// ─────────────────────────────────────────────────────────────

export type SpesaPersona = {
  attore: string;
  generazioni: number;
  claude: number;
  totale: number;
  operazioni: number;
  ultimo: string | null;
};

/**
 * La spesa per persona, negli ultimi `giorni`.
 *
 * Un account con tre persone dentro vedeva un totale e nessun nome: «chi ha
 * bruciato il pool giovedì» non era una domanda con una risposta. Le spese di
 * sistema — cron, coda, callback del fornitore — non hanno una sessione e
 * restano «(non tracciato)»: attribuirle a qualcuno sarebbe peggio che
 * lasciarle senza nome.
 *
 * Due voci separate perché sono due soldi diversi: le generazioni sono euro di
 * valore generativo, le chiamate a Claude sono token a listino. Sommarle in
 * una colonna sola nasconderebbe quale delle due sta crescendo.
 */
export async function spesaPerPersona(brand: string, giorni = 30): Promise<SpesaPersona[]> {
  const da = new Date(Date.now() - giorni * 86400_000).toISOString().slice(0, 10);
  const { data } = await getServerSupabase()
    .from("v_spesa_persona")
    .select("attore, voce, euro, operazioni, giorno")
    .eq("brand", brand).gte("giorno", da);

  const righe = (data as { attore: string; voce: string; euro: number; operazioni: number; giorno: string }[] | null) ?? [];
  const per = new Map<string, SpesaPersona>();
  for (const r of righe) {
    const k = r.attore;
    const x = per.get(k) ?? { attore: k, generazioni: 0, claude: 0, totale: 0, operazioni: 0, ultimo: null };
    const e = Number(r.euro) || 0;
    if (r.voce === "claude") x.claude += e; else x.generazioni += e;
    x.totale += e;
    x.operazioni += Number(r.operazioni) || 0;
    if (x.ultimo == null || r.giorno > x.ultimo) x.ultimo = r.giorno;
    per.set(k, x);
  }
  return [...per.values()].sort((a, b) => b.totale - a.totale);
}
