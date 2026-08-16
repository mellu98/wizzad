import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { conti, finestra, giorniResidui, ritmo, serie, unitario, type Conti, type GiornoSerie } from "@/lib/utilizzo-conti";

// L'utilizzo della piattaforma: chi consuma, quanto, e quanto ci guadagni.
//
// La domanda che questa pagina risponde non è «quanto hanno speso»: è **quanto
// costa a noi quello che hanno speso**. Sono due numeri diversi perché fra il
// fornitore e il cliente ci sono due prezzi — quello a cui compriamo il valore
// (pool) e quello a cui lo vendiamo (pacchetti) — e il ricarico vive lì in
// mezzo.
//
// Tre regole ferme:
//
// 1. **Solo `settled` è spesa.** Le righe `reserved` sono prenotazioni sul
//    tetto, non soldi usciti; le `released` sono prenotazioni restituite
//    perché il job è fallito. Contarle gonfierebbe il consumo di ogni cliente
//    che ha avuto un errore, cioè di tutti.
//    Di una riga consolidata vale `actual`, il costo che il fornitore ha
//    confermato. Quando manca resta la stima con cui era stata prenotata: è
//    l'unica cosa che sappiamo, e scartarla direbbe «zero» al posto di «non
//    confermato». La pagina però dichiara **quanta parte del totale è stima**,
//    perché un numero stimato presentato come misurato è la bugia più facile
//    da raccontarsi.
// 2. **Il ricarico non si scrive.** Si ricalcola da due prezzi che cambiano a
//    ogni ricarica del pool e a ogni ritocco del listino.
// 3. **Chi porta la propria chiave non ha ricarico**, e non è un buco nei
//    dati: in modo `kie_diretto` il fornitore lo paga il cliente. Sommarlo al
//    resto farebbe sembrare in perdita un cliente che non ci costa niente.

export type RigaAccount = {
  brand: string;
  name: string;
  modo: string;
  piano: string;
  stato: string;
  /** euro di valore consumati nella finestra */
  valore: number;
  /** generazioni consolidate nella finestra */
  generazioni: number;
  /** media al giorno sulla finestra intera, zeri compresi */
  media: number;
  /** il giorno di picco e quanto ha fatto */
  picco: { day: string; valore: number } | null;
  /** il tetto giornaliero configurato; 0 = fermo, null = non impostato */
  tetto: number | null;
  /** quanto del tetto ha usato nel giorno di picco: 1 = l'ha esaurito */
  piccoSulTetto: number | null;
  saldo: number | null;
  /** fra quanti giorni finisce il saldo al ritmo attuale */
  giorniAlSaldoZero: number | null;
  /** il prezzo a cui QUESTO cliente ha comprato il valore, dai suoi ordini */
  prezzoUnitario: number | null;
  /** vero quando il prezzo non è suo ma la media di piattaforma */
  prezzoStimato: boolean;
  c: Conti;
};

export type RigaMotore = {
  chiave: string;
  provider: string;
  kind: string;
  label: string | null;
  generazioni: number;
  valore: number;
  /** quota sul valore totale della finestra */
  quota: number;
};

export type Movimento = {
  id: number; brand: string; tipo: string; importo: number;
  nota: string | null; attore: string | null; quando: string;
};

export type Utilizzo = {
  giorni: number;
  oggi: string;
  serie: GiornoSerie[];
  accounts: RigaAccount[];
  motori: RigaMotore[];
  movimenti: Movimento[];
  /** quanto paghiamo noi un euro di valore, dal pool */
  costoUnitario: number | null;
  /** quanto lo paga il cliente medio, dagli ordini venduti */
  prezzoMedio: number | null;
  /** il totale della piattaforma nella finestra */
  totale: Conti;
  generazioni: number;
  poolResiduo: number;
  /** valore venduto e non ancora consumato: è quello che il pool deve coprire */
  impegnato: number;
  /** quanta parte del valore è la stima di prenotazione e non il costo confermato */
  stimato: number;
  errore?: string;
};

const VUOTO: Utilizzo = {
  giorni: 30, oggi: "", serie: [], accounts: [], motori: [], movimenti: [],
  costoUnitario: null, prezzoMedio: null,
  totale: { valore: 0, costo: null, ricavo: null, ricarico: null, ricaricoPct: null },
  generazioni: 0, poolResiduo: 0, impegnato: 0, stimato: 0,
};

export async function leggiUtilizzo(giorni = 30): Promise<Utilizzo> {
  const n = [7, 30, 90].includes(giorni) ? giorni : 30;
  // La giornata è quella di Roma, come ogni aggregazione del sistema: `day` in
  // `ai_spend` è già scritto in quel fuso, e leggerlo in UTC sposterebbe di un
  // giorno tutto ciò che è successo dopo le 23.
  const oggi = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Rome" }))
    .toISOString().slice(0, 10);
  const giorniLista = finestra(n, oggi);
  const dal = giorniLista[0];

  try {
    const supabase = getServerSupabase();
    const [spesaRes, accRes, saldoRes, budRes, poolRes, ordRes, modelliRes, ledgerRes] = await Promise.all([
      supabase.from("ai_spend")
        .select("brand, day, provider, kind, reserved, actual, model_ref")
        .eq("status", "settled").gte("day", dal),
      supabase.from("accounts").select("brand, name, plan, status, crediti_modo").order("brand"),
      supabase.from("v_credit_saldo").select("*"),
      supabase.from("ai_budget").select("brand, daily_cap"),
      supabase.from("v_pool_stato").select("*").limit(1).maybeSingle(),
      supabase.from("credit_orders").select("brand, prezzo_eur, valore_eur, stato"),
      supabase.from("ai_models").select("id, label, provider, kind"),
      supabase.from("credit_ledger")
        .select("id, brand, tipo, importo_eur, nota, attore, creato_il")
        .order("id", { ascending: false }).limit(80),
    ]);

    type Spesa = { brand: string; day: string; provider: string; kind: string; reserved: number; actual: number | null; model_ref: number | null };
    const spesa = ((spesaRes.data as Spesa[]) ?? []);
    // Il costo di una riga: quello confermato dal fornitore, e in sua assenza
    // la stima con cui era stata prenotata.
    const costoRiga = (s: Spesa) => Number(s.actual ?? s.reserved ?? 0);

    // ── I due prezzi unitari ────────────────────────────────────────────────
    const pool = poolRes.data as Record<string, unknown> | null;
    const costoUnitario = pool?.costo_unitario == null ? null : Number(pool.costo_unitario);
    const poolResiduo = Number(pool?.residuo ?? 0);

    // Solo gli ordini **pagati**: un ordine aperto o rimborsato non dice a che
    // prezzo il cliente ha comprato, dice che non ha comprato.
    const perPrezzo = ((ordRes.data as { brand: string; prezzo_eur: number; valore_eur: number; stato: string }[]) ?? [])
      .filter((o) => o.stato === "pagato");
    const prezzoMedio = unitario(
      perPrezzo.reduce((s, o) => s + Number(o.prezzo_eur), 0),
      perPrezzo.reduce((s, o) => s + Number(o.valore_eur), 0),
    );
    // Il prezzo di ogni cliente viene dai SUOI ordini: chi ha comprato il
    // pacchetto grande ha pagato meno all'euro, e mediarlo con gli altri
    // nasconderebbe proprio la differenza che il listino serve a creare.
    const prezzoDi: Record<string, number | null> = {};
    const perCliente: Record<string, { p: number; v: number }> = {};
    for (const o of perPrezzo) {
      (perCliente[o.brand] ??= { p: 0, v: 0 });
      perCliente[o.brand].p += Number(o.prezzo_eur);
      perCliente[o.brand].v += Number(o.valore_eur);
    }
    for (const [b, x] of Object.entries(perCliente)) prezzoDi[b] = unitario(x.p, x.v);

    // ── La serie giornaliera ────────────────────────────────────────────────
    const movimentiSerie = spesa.map((s) => ({
      brand: s.brand, day: String(s.day), valore: costoRiga(s),
    }));
    const serieGiorni = serie(movimentiSerie, giorniLista);

    // ── I motori: la stessa domanda di «per modello» in Claude ──────────────
    const modelli = Object.fromEntries(
      ((modelliRes.data as { id: number; label: string | null; provider: string; kind: string }[]) ?? [])
        .map((m) => [m.id, m]),
    );
    const perMotore: Record<string, RigaMotore> = {};
    for (const s of spesa) {
      const m = s.model_ref ? modelli[s.model_ref] : undefined;
      const chiave = `${s.provider}·${s.kind}·${m?.label ?? ""}`;
      (perMotore[chiave] ??= {
        chiave, provider: s.provider, kind: s.kind, label: m?.label ?? null,
        generazioni: 0, valore: 0, quota: 0,
      });
      perMotore[chiave].generazioni += 1;
      perMotore[chiave].valore += costoRiga(s);
    }
    const valoreTotale = spesa.reduce((t, s) => t + costoRiga(s), 0);
    const motori = Object.values(perMotore)
      .map((m) => ({ ...m, quota: valoreTotale > 0 ? m.valore / valoreTotale : 0 }))
      .sort((a, b) => b.valore - a.valore);

    // ── Gli account ─────────────────────────────────────────────────────────
    const saldi = Object.fromEntries(
      ((saldoRes.data as Record<string, unknown>[]) ?? []).map((s) => [String(s.brand), Number(s.saldo ?? 0)]),
    );
    const tetti = Object.fromEntries(
      ((budRes.data as { brand: string; daily_cap: number }[]) ?? []).map((b) => [b.brand, Number(b.daily_cap)]),
    );

    const accounts: RigaAccount[] = ((accRes.data as Record<string, unknown>[]) ?? []).map((a) => {
      const brand = String(a.brand);
      const mie = spesa.filter((s) => s.brand === brand);
      const valore = mie.reduce((t, s) => t + costoRiga(s), 0);
      const perGiorno: Record<string, number> = {};
      for (const s of mie) perGiorno[String(s.day)] = (perGiorno[String(s.day)] ?? 0) + costoRiga(s);
      const picco = Object.entries(perGiorno)
        .map(([day, v]) => ({ day, valore: v }))
        .sort((x, y) => y.valore - x.valore)[0] ?? null;
      const tetto = tetti[brand] ?? null;
      const modo = String(a.crediti_modo ?? "kie_diretto");
      const media = ritmo(valore, n);
      const saldo = modo === "jarvis" ? (saldi[brand] ?? 0) : null;
      const prezzoSuo = prezzoDi[brand] ?? null;
      // Il ricarico esiste solo su chi compra da noi. Con la chiave sua il
      // fornitore lo paga lui: mostrare un margine sarebbe inventarlo.
      const prezzo = modo === "jarvis" ? (prezzoSuo ?? prezzoMedio) : null;
      return {
        brand, name: String(a.name), modo,
        piano: String(a.plan ?? "—"), stato: String(a.status ?? "active"),
        valore, generazioni: mie.length, media, picco,
        tetto,
        piccoSulTetto: picco && tetto ? picco.valore / tetto : null,
        saldo,
        giorniAlSaldoZero: saldo === null ? null : giorniResidui(saldo, media),
        prezzoUnitario: prezzo,
        prezzoStimato: modo === "jarvis" && prezzoSuo === null && prezzoMedio !== null,
        c: conti(valore, modo === "jarvis" ? costoUnitario : null, prezzo),
      };
    }).sort((x, y) => y.valore - x.valore);

    // Il totale di piattaforma somma solo chi gira sul nostro pool: è l'unico
    // valore che ci è costato qualcosa.
    const suNoi = accounts.filter((a) => a.modo === "jarvis");
    const valoreNostro = suNoi.reduce((t, a) => t + a.valore, 0);
    const impegnato = suNoi.reduce((t, a) => t + Math.max(a.saldo ?? 0, 0), 0);

    return {
      giorni: n, oggi, serie: serieGiorni, accounts, motori,
      movimenti: ((ledgerRes.data as Record<string, unknown>[]) ?? []).map((m) => ({
        id: Number(m.id), brand: String(m.brand), tipo: String(m.tipo),
        importo: Number(m.importo_eur), nota: (m.nota as string) ?? null,
        attore: (m.attore as string) ?? null, quando: String(m.creato_il),
      })),
      costoUnitario, prezzoMedio,
      totale: conti(valoreNostro, costoUnitario, prezzoMedio),
      generazioni: spesa.length,
      poolResiduo, impegnato,
      stimato: spesa.filter((s) => s.actual == null).reduce((t, s) => t + Number(s.reserved ?? 0), 0),
    };
  } catch (e) {
    return { ...VUOTO, giorni: n, oggi, errore: (e as Error).message };
  }
}
