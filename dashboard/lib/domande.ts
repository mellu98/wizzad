import "server-only";
import { getServerSupabase } from "./supabase";
import { brandAttivo } from "@/lib/brand";

// Le domande che un operatore ecommerce si fa davvero, con la risposta accanto.
//
// Il software aveva già i numeri: stavano in dodici pagine diverse, e per
// sapere se la giornata andava bene bisognava saperle aprire tutte nell'ordine
// giusto. Il valore di questo file è tutto qui — non calcola niente di nuovo,
// mette le domande al posto delle dashboard.
//
// Tre regole ferme:
//   1. una domanda senza dato non riceve una stima: riceve «manca questo, si
//      abilita così». Un numero inventato è peggio di un buco dichiarato.
//   2. ogni risposta porta il posto dove si agisce, non dove si guarda.
//   3. l'ordine è per gravità, non per tema: in cima ciò che ti sta costando
//      soldi adesso.


export type Stato = "ok" | "attenzione" | "male" | "manca";

export type Risposta = {
  id: string;
  domanda: string;
  /** la risposta in una frase, col numero dentro */
  risposta: string;
  stato: Stato;
  /** cosa fare, se c'è qualcosa da fare */
  azione?: string;
  dove?: { label: string; href: string };
  /** quanto pesa se questa domanda resta senza risposta */
  pain: 1 | 2 | 3;
};

const eur = (v: number | null | undefined) =>
  v == null ? "n/d" : new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(v));
const eur2 = (v: number | null | undefined) =>
  v == null ? "n/d" : new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(Number(v));
const pct = (v: number | null | undefined, d = 1) =>
  v == null ? "n/d" : (100 * Number(v)).toFixed(d).replace(".", ",") + "%";
const n = (v: unknown) => (v == null ? null : Number(v));

export async function rispondi(): Promise<{ risposte: Risposta[]; aggiornato: string }> {
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const oggi = new Date().toISOString().slice(0, 10);
  const da30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);

  const [cpa, pace, inc, cod, fresh, acc, bud, ads, prodotti, ricorrenti] = await Promise.all([
    sb.from("v_cpa_target").select("*").eq("brand", BRAND).maybeSingle(),
    sb.from("v_today_pace").select("*").eq("brand", BRAND).maybeSingle(),
    sb.from("v_daily_incassato").select("*").eq("brand", BRAND).order("date", { ascending: false }).limit(1).maybeSingle(),
    sb.from("v_daily_cod_status_value").select("*").eq("brand", BRAND).order("date", { ascending: false }).limit(1).maybeSingle(),
    sb.from("v_source_freshness").select("source, is_stale, age_minutes, last_status").eq("brand", BRAND),
    sb.from("v_trackem_accuracy").select("ordini_totali, ordini_attribuiti").eq("brand", BRAND).gte("giorno", da30),
    sb.from("v_ai_budget_today").select("daily_cap, speso, residuo").eq("brand", BRAND).maybeSingle(),
    sb.from("v_ads_window").select("ad_id, ad_name, effective_status, spend, ordini_reali, cpa_reale, cpa_consegnato, delivery_rate_ad").eq("brand", BRAND),
    sb.from("products").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    sb.from("recurring_costs").select("id", { count: "exact", head: true }).eq("brand", BRAND),
  ]);

  const u = (cpa.data ?? {}) as Record<string, unknown>;
  const p = (pace.data ?? {}) as Record<string, unknown>;
  const i = (inc.data ?? {}) as Record<string, unknown>;
  const c = (cod.data ?? {}) as Record<string, unknown>;
  const b = (bud.data ?? {}) as Record<string, unknown>;
  const righeAds = (ads.data as Record<string, unknown>[]) ?? [];
  const sorgenti = (fresh.data as { source: string; is_stale: boolean; age_minutes: number; last_status: string | null }[]) ?? [];
  const accRighe = (acc.data as { ordini_totali: number; ordini_attribuiti: number }[]) ?? [];

  const R: Risposta[] = [];
  const senzaDato = (id: string, domanda: string, cosa: string, dove: Risposta["dove"], pain: Risposta["pain"]) =>
    R.push({ id, domanda, risposta: `Non posso rispondere: ${cosa}`, stato: "manca", dove, pain });

  // ── 1. Sto guadagnando? ─────────────────────────────────────────────────
  const margine = n(u.margine_netto_attuale);
  const target = n(u.target_net_margin);
  if (margine == null) {
    senzaDato("margine", "Sto guadagnando?", "servono ordini con esito COD chiuso negli ultimi giorni.",
      { label: "Ordini", href: "/ordini" }, 3);
  } else {
    const ok = target != null && margine >= target;
    R.push({
      id: "margine", pain: 3,
      domanda: "Sto guadagnando?",
      risposta: `Margine netto attuale ${pct(margine)}${target != null ? ` su un obiettivo del ${pct(target)}` : ""}.`,
      stato: margine < 0 ? "male" : ok ? "ok" : "attenzione",
      azione: margine < 0
        ? "Sei in perdita: la leva più rapida è staccare le inserzioni sopra il break-even."
        : ok ? undefined : "Sotto obiettivo: alza il CPA target o taglia le inserzioni peggiori.",
      dove: { label: "Soglie e CPA", href: "/trackem/soglie" },
    });
  }

  // ── 2. Che CPA mi posso permettere? ─────────────────────────────────────
  const cpaT = n(u.cpa_target), cpaB = n(u.cpa_breakeven), cpaR = n(u.cpa_reale);
  if (cpaT == null) {
    senzaDato("cpa", "Fino a quanto posso pagare un ordine?", "serve lo storico degli esiti COD per calcolare la soglia.",
      { label: "Consegne COD", href: "/fulfillment" }, 3);
  } else {
    R.push({
      id: "cpa", pain: 3,
      domanda: "Fino a quanto posso pagare un ordine?",
      risposta: `Target ${eur2(cpaT)} · break-even ${eur2(cpaB)}${cpaR != null ? ` · stai pagando ${eur2(cpaR)}` : ""}.`,
      stato: cpaR == null ? "ok" : cpaR > (cpaB ?? Infinity) ? "male" : cpaR > cpaT ? "attenzione" : "ok",
      azione: cpaR != null && cpaB != null && cpaR > cpaB
        ? "Stai pagando sopra il muro: ogni ordine in più ti costa soldi."
        : undefined,
      dove: { label: "Soglie e CPA", href: "/trackem/soglie" },
    });
  }

  // ── 3. Quanto posso ancora spendere oggi? ───────────────────────────────
  const residuo = n(p.budget_residuo_target);
  if (residuo == null) {
    senzaDato("pace", "Quanto posso ancora spendere oggi?", "servono la spesa di oggi da Meta e la soglia CPA.",
      { label: "Gestione ads", href: "/trackem/ads" }, 3);
  } else {
    R.push({
      id: "pace", pain: 3,
      domanda: "Quanto posso ancora spendere oggi?",
      risposta: `${eur(residuo)} per restare nel target — spesi ${eur(n(p.spesa_oggi))} per ${n(p.ordini_oggi) ?? 0} ordini (CPA ${eur2(n(p.cpa_oggi))}).`,
      stato: residuo <= 0 ? "male" : residuo < 50 ? "attenzione" : "ok",
      azione: residuo <= 0 ? "Budget di oggi esaurito rispetto al target: ogni euro in più erode il margine." : undefined,
      dove: { label: "Ritmo di oggi", href: "/trackem/ads" },
    });
  }

  // ── 4. Quale inserzione stacco adesso? ──────────────────────────────────
  if (righeAds.length === 0) {
    senzaDato("ads", "Quale inserzione stacco adesso?", "Meta non è ancora sincronizzata a livello di inserzione.",
      { label: "Collega Meta", href: "/integrazioni/meta" }, 3);
  } else {
    const attive = righeAds.filter((r) => String(r.effective_status ?? "").toUpperCase() === "ACTIVE");
    const daStaccare = attive.filter((r) => {
      const cr = n(r.cpa_reale), sp = n(r.spend) ?? 0, ord = n(r.ordini_reali) ?? 0;
      if (cpaB == null) return false;
      if (ord === 0 && cpaT != null && sp >= 2 * cpaT) return true;  // due volte il target, zero ordini
      return cr != null && cr > cpaB;
    });
    const sprecato = daStaccare.reduce((t, r) => t + (n(r.spend) ?? 0), 0);
    R.push({
      id: "ads", pain: 3,
      domanda: "Quale inserzione stacco adesso?",
      risposta: daStaccare.length === 0
        ? `Nessuna: tutte le ${attive.length} inserzioni attive stanno sotto il break-even.`
        : `${daStaccare.length} su ${attive.length} attive sono da staccare — ${eur(sprecato)} già spesi sopra il muro.`,
      stato: daStaccare.length === 0 ? "ok" : "male",
      azione: daStaccare.length > 0
        ? `Le prime: ${daStaccare.slice(0, 3).map((r) => String(r.ad_name ?? r.ad_id)).join(", ")}.`
        : undefined,
      dove: { label: "Verdetti sulle ads", href: "/trackem/ads" },
    });
  }

  // ── 5. Quanti soldi devo ancora incassare? ──────────────────────────────
  const attesa = n(i.cod_attesa_valore) ?? n(i.previsto_pending);
  if (attesa == null) {
    senzaDato("cassa", "Quanti soldi devo ancora incassare?", "servono ordini COD in transito.",
      { label: "Consegne COD", href: "/fulfillment" }, 3);
  } else {
    R.push({
      id: "cassa", pain: 3,
      domanda: "Quanti soldi devo ancora incassare?",
      risposta: `${eur(attesa)} in viaggio verso l'incasso, contro ${eur(n(i.incassato_reale))} già incassati.`,
      stato: "ok",
      azione: "È la cassa che arriverà: nel COD è la differenza fra sembrare in perdita ed esserlo.",
      dove: { label: "Incassato", href: "/finance/pnl" },
    });
  }

  // ── 6. Quanto è bloccato in giacenza e resi? ────────────────────────────
  const giac = n(c.val_giacenza), resi = n(c.val_returned);
  if (giac == null) {
    senzaDato("giacenze", "Quanto ho bloccato in giacenza?", "servono gli esiti spedizione da WiDrop.",
      { label: "Collega WiDrop", href: "/integrazioni/widrop" }, 2);
  } else {
    const tot = giac + (resi ?? 0);
    R.push({
      id: "giacenze", pain: 2,
      domanda: "Quanto ho bloccato in giacenza e resi?",
      risposta: `${eur(giac)} in giacenza e ${eur(resi)} in resi: ${eur(tot)} che hai pagato di spedizione senza incassare.`,
      stato: tot > 0 ? "attenzione" : "ok",
      azione: tot > 0 ? "Le giacenze si recuperano solo chiamando il cliente prima che il pacco torni." : undefined,
      dove: { label: "Fulfillment", href: "/fulfillment" },
    });
  }

  // ── 7. Quanti ordini si consegnano davvero? ─────────────────────────────
  const dr = n(u.delivery_rate);
  if (dr == null) {
    senzaDato("consegne", "Quanti ordini si consegnano davvero?", "serve lo storico degli esiti COD.",
      { label: "Consegne COD", href: "/fulfillment" }, 3);
  } else {
    R.push({
      id: "consegne", pain: 3,
      domanda: "Quanti ordini si consegnano davvero?",
      risposta: `${pct(dr)} consegnati su ${n(u.n_terminali) ?? 0} ordini chiusi. Giacenze ${pct(n(u.giacenza_rate))}.`,
      stato: dr >= 0.75 ? "ok" : dr >= 0.6 ? "attenzione" : "male",
      azione: dr < 0.75
        ? "Sotto il 75% la consegna mangia il margine: è il numero che sposta il CPA target più di ogni altro."
        : undefined,
      dove: { label: "Consegne COD", href: "/fulfillment" },
    });
  }

  // ── 8. Cosa mi costa di più su ogni ordine? ─────────────────────────────
  const voci = [
    { k: "prodotto", v: n(u.cogs_acq) }, { k: "spedizione", v: n(u.spedizione_acq) },
    { k: "giacenze", v: n(u.giacenza_acq) }, { k: "resi", v: n(u.reso_acq) },
    { k: "fee", v: n(u.fee_acq) }, { k: "fissi", v: n(u.cfix_acq) },
  ].filter((x) => x.v != null && x.v > 0).sort((a, b) => (b.v ?? 0) - (a.v ?? 0));
  if (voci.length === 0) {
    senzaDato("costi", "Cosa mi costa di più su ogni ordine?", "servono le regole di costo in cost_rules.",
      { label: "Regole di costo", href: "/finance/pnl" }, 2);
  } else {
    R.push({
      id: "costi", pain: 2,
      domanda: "Cosa mi costa di più su ogni ordine?",
      risposta: `${voci.map((x) => `${x.k} ${eur2(x.v)}`).join(" · ")} — in totale ${eur2(n(u.cvar_acq))} per ordine acquisito.`,
      stato: "ok",
      azione: `La voce più grossa è ${voci[0].k}: è lì che un punto di margine costa meno da recuperare.`,
      dove: { label: "P&L", href: "/finance/pnl" },
    });
  }

  // ── 9. I costi fissi sono dentro il calcolo? ────────────────────────────
  const mancano = u.costi_fissi_mancanti === true || (ricorrenti.count ?? 0) === 0;
  R.push({
    id: "fissi", pain: 2,
    domanda: "I costi fissi sono dentro il calcolo?",
    risposta: mancano
      ? "No: nessun costo fisso registrato, quindi la soglia CPA è più generosa del vero."
      : `Sì: ${ricorrenti.count} costi ricorrenti, ${eur2(n(u.cfix_acq))} scaricati su ogni ordine.`,
    stato: mancano ? "attenzione" : "ok",
    azione: mancano ? "Aggiungi abbonamenti, agenzia, stipendi: senza, credi di poter pagare più di quanto puoi." : undefined,
    dove: { label: "Costi ricorrenti", href: "/finance/pnl" },
  });

  // ── 10. I miei dati sono aggiornati? ───────────────────────────────────
  if (sorgenti.length === 0) {
    senzaDato("freschezza", "I dati che sto guardando sono aggiornati?", "nessuna sorgente registra ancora le sincronizzazioni.",
      { label: "Integrazioni", href: "/integrazioni" }, 3);
  } else {
    const vecchie = sorgenti.filter((s) => s.is_stale);
    R.push({
      id: "freschezza", pain: 3,
      domanda: "I dati che sto guardando sono aggiornati?",
      risposta: vecchie.length === 0
        ? `Sì: tutte le ${sorgenti.length} sorgenti sincronizzate di recente.`
        : `No: ${vecchie.map((s) => `${s.source} (${Math.round(s.age_minutes / 60)}h)`).join(", ")} in ritardo.`,
      stato: vecchie.length === 0 ? "ok" : "male",
      azione: vecchie.length > 0
        ? "Ogni decisione presa su questi numeri è presa alla cieca: sistema prima la sincronizzazione."
        : undefined,
      dove: { label: "Integrazioni", href: "/integrazioni" },
    });
  }

  // ── 11. Posso fidarmi dell'attribuzione? ───────────────────────────────
  const tot = accRighe.reduce((t, r) => t + Number(r.ordini_totali ?? 0), 0);
  const attr = accRighe.reduce((t, r) => t + Number(r.ordini_attribuiti ?? 0), 0);
  if (tot === 0) {
    senzaDato("tracking", "Posso fidarmi di quello che Meta mi dice?", "Track'em non ha ancora raccolto ordini.",
      { label: "Attiva Track'em", href: "/trackem/setup" }, 3);
  } else {
    const q = attr / tot;
    R.push({
      id: "tracking", pain: 3,
      domanda: "Posso fidarmi di quello che Meta mi dice?",
      risposta: `${pct(q)} degli ordini è attribuito a una campagna (${attr} su ${tot}, ultimi 30 giorni).`,
      stato: q >= 0.7 ? "ok" : q >= 0.4 ? "attenzione" : "male",
      azione: q < 0.7
        ? "Sotto il 70% il CPA per inserzione è indicativo: controlla che gli URL delle ads portino utm_campaign, utm_content e utm_term."
        : undefined,
      dove: { label: "Track'em", href: "/trackem" },
    });
  }

  // ── 12. Quanto sto spendendo in AI? ────────────────────────────────────
  const cap = n(b.daily_cap) ?? 0;
  R.push({
    id: "ai", pain: 1,
    domanda: "Quanto mi costa il lavoro creativo con l'AI?",
    risposta: cap <= 0
      ? "Tetto giornaliero a zero: nessuna generazione può partire."
      : `${eur2(n(b.speso))} spesi oggi su un tetto di ${eur2(cap)}, ${eur2(n(b.residuo))} residui.`,
    stato: cap <= 0 ? "attenzione" : "ok",
    azione: cap <= 0 ? "Alza il tetto in Studio, altrimenti la fabbrica creativa è ferma." : undefined,
    dove: { label: "Motori e budget", href: "/studio/motori" },
  });

  // ── 13. Ho abbastanza magazzino? ───────────────────────────────────────
  // Questa non ha risposta e non me la invento: il dato non esiste nel sistema.
  R.push({
    id: "stock", pain: 3,
    domanda: "Ho abbastanza magazzino per la spesa che sto facendo?",
    risposta: (prodotti.count ?? 0) === 0
      ? "Non posso rispondere: nel sistema non c'è né l'anagrafica prodotti né una quantità di magazzino."
      : `Non posso rispondere: ci sono ${prodotti.count} prodotti ma nessuna giacenza di magazzino registrata.`,
    stato: "manca",
    azione: "È il buco più costoso che resta: scalare le ads e finire le scorte significa pagare traffico per ordini che non puoi spedire.",
    dove: { label: "Prodotti", href: "/ordini" },
  });

  // ── 14. Il mio prodotto migliore quale è? ──────────────────────────────
  R.push({
    id: "prodotti", pain: 2,
    domanda: "Quale prodotto o offerta rende di più?",
    risposta: (prodotti.count ?? 0) === 0
      ? "Non posso rispondere: gli ordini non sono ancora collegati a un prodotto."
      : `${prodotti.count} prodotti in anagrafica, ma il P&L non è ancora spezzato per prodotto.`,
    stato: "manca",
    azione: "Serve il P&L per prodotto: con un solo prodotto attivo non è urgente, col secondo lo diventa.",
    dove: { label: "P&L", href: "/finance/pnl" },
  });

  // ── 15. Cosa faccio adesso? ────────────────────────────────────────────
  // Si costruisce da sola: è la somma delle risposte che chiedono un'azione.
  const daFare = R.filter((r) => r.stato === "male" || r.stato === "attenzione").sort((a, b) => b.pain - a.pain);
  R.push({
    id: "adesso", pain: 3,
    domanda: "Cosa devo fare adesso?",
    risposta: daFare.length === 0
      ? "Niente di urgente: i numeri sono dentro le soglie. Usa il tempo per creativi nuovi."
      : `${daFare.length} cose chiedono attenzione. La prima: ${daFare[0].domanda.toLowerCase().replace(/\?$/, "")} — ${daFare[0].azione ?? daFare[0].risposta}`,
    stato: daFare.length === 0 ? "ok" : daFare[0].stato,
    dove: daFare[0]?.dove ?? { label: "Studio", href: "/studio" },
  });

  // In cima ciò che costa soldi adesso, poi il resto.
  const peso: Record<Stato, number> = { male: 0, attenzione: 1, manca: 2, ok: 3 };
  const ordinate = [
    ...R.filter((r) => r.id === "adesso"),
    ...R.filter((r) => r.id !== "adesso").sort((a, b) => peso[a.stato] - peso[b.stato] || b.pain - a.pain),
  ];

  return { risposte: ordinate, aggiornato: oggi };
}
