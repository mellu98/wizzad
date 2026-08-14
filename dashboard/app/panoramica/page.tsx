import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import HomeSlider, { type ToolForte } from "@/components/HomeSlider";
import { rispondi } from "@/lib/domande";
import { TOOLS, TOOL_CATEGORIES } from "@/lib/tools/registry";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { leggiConto } from "@/lib/account";
import { PanoramicaStudio, datiPanoramicaStudio } from "./studio";

export const dynamic = "force-dynamic";

// La porta d'ingresso di Jarvis.
//
// Prima qui c'era il P&L: la pagina più densa del sistema, aperta prima ancora
// di sapere cosa si stava cercando. Il P&L non è sparito — sta in /dashboard,
// e ci si arriva da qui in un click. Ma la prima schermata deve rispondere a
// una domanda diversa: «cosa apro adesso».
//
// Tre blocchi, in quest'ordine:
//   1. cosa ti sta costando soldi in questo momento (dalle Domande, dati veri);
//   2. i pochi tool che valgono davvero, in una fila che si scorre;
//   3. tutto il resto, diviso per cosa stai facendo — non per dove sta il codice.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

function saluto(): string {
  const ora = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", hour: "2-digit", hour12: false,
  }).format(new Date()));
  if (ora < 12) return "Buongiorno";
  if (ora < 18) return "Buon pomeriggio";
  return "Buonasera";
}

type Bottone = { label: string; href: string; nota: string };
type Gruppo = { titolo: string; ic: string; sub: string; bottoni: Bottone[] };

const GRUPPI: Gruppo[] = [
  {
    titolo: "Numeri", ic: "◴",
    sub: "Cosa è successo davvero, e quanto puoi ancora spendere.",
    bottoni: [
      { label: "Dashboard P&L", href: "/dashboard", nota: "Il conto economico del mese, giorno per giorno" },
      { label: "Domande", href: "/domande", nota: "Le domande operative con la risposta accanto" },
      { label: "Soglie CPA", href: "/trackem/soglie", nota: "Fino a quanto puoi pagare un ordine" },
      { label: "Inserzioni", href: "/trackem/ads", nota: "Quale ad si stacca e perché" },
      { label: "Track'em", href: "/trackem", nota: "Tracking first-party e attribuzione" },
      { label: "Ordini", href: "/vendite/ordini", nota: "Ogni ordine, con il suo stato COD" },
      { label: "Consegne COD", href: "/fulfillment", nota: "Consegnati, giacenze, resi" },
      { label: "CPD per coorti", href: "/finance/cpd", nota: "Costo per consegnato per coorte" },
    ],
  },
  {
    titolo: "Produrre", ic: "✦",
    sub: "Dove nasce il materiale che poi va in campagna.",
    bottoni: [
      { label: "Studio", href: "/studio", nota: "La fabbrica creativa: ads, avatar, clip, montaggio" },
      { label: "Tools", href: "/tools", nota: "Catalogo: copy, script, ricerca, simulatori" },
      { label: "Simulatore cassa & stock", href: "/piano/simulatore", nota: "Quanto stock e quanta cassa servono per scalare" },
      { label: "Bibbia del brand", href: "/bibbia", nota: "La verità strategica: prodotto, avatar, angle" },
    ],
  },
  {
    titolo: "Lavoro AI", ic: "◈",
    sub: "Hermes e gli agenti: cosa stanno facendo e cosa aspetta te.",
    bottoni: [
      { label: "Hermes", href: "/hermes", nota: "L'orchestratore: gli dai un obiettivo, lo esegue" },
      { label: "Task", href: "/hermes/tasks", nota: "La board operativa" },
      { label: "Approvazioni", href: "/hermes/approvazioni", nota: "Le proposte che aspettano il tuo sì" },
      { label: "Agenti", href: "/hermes/agenti", nota: "Chi lavora, sotto quale manager" },
      { label: "Esecuzioni", href: "/hermes/runs", nota: "Run, step, costo, errore reale" },
      { label: "Lavagna", href: "/hermes/playground", nota: "Il playground delle esecuzioni" },
    ],
  },
  {
    titolo: "Sistema", ic: "⇄",
    sub: "Le fonti dei dati e i collegamenti verso l'esterno.",
    bottoni: [
      { label: "Integrazioni", href: "/integrazioni", nota: "Shopify, Meta, WiDrop, KIE, Claude" },
      { label: "Collegamenti MCP", href: "/integrazioni/mcp", nota: "Il tuo Claude entra dentro Jarvis" },
      { label: "Modelli e app", href: "/studio/motori", nota: "Con quale motore genera lo Studio" },
      { label: "Installazione Track'em", href: "/trackem/setup", nota: "Lo script sul negozio e gli UTM" },
      { label: "Graphify", href: "/graph", nota: "La mappa del sistema" },
    ],
  },
];

export default async function Home() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  // Chi saluta, e con quali stanze. Il nome viene dalla sessione — un saluto
  // scolpito nel codice saluta il fondatore anche a casa d'altri.
  const [io, conto] = await Promise.all([utenteCorrente(), leggiConto(BRAND)]);
  const nome = (() => {
    const base = io?.email?.split("@")[0] ?? "capo";
    return base.charAt(0).toUpperCase() + base.slice(1);
  })();

  // Chi ha solo lo Studio riceve la SUA panoramica: stessa gerarchia (prima
  // ciò che blocca, poi dove si lavora), caselle riempite con le domande di
  // quell'area. CPA e verdetti a chi non ha il modulo numeri sono una home
  // che parla d'altro.
  if (!conto.moduli.includes("numeri")) {
    const d = await datiPanoramicaStudio(BRAND);
    return (
      <div className="shell">
        <Sidebar active="Panoramica" />
        <main className="main">
          <div className="topbar">
            <div className="breadcrumb"><span>⌂</span><span className="cur">Panoramica</span></div>
          </div>
          <PanoramicaStudio d={d} saluto={saluto()} nome={nome} />
        </main>
      </div>
    );
  }

  const [dom, budRes, progRes] = await Promise.all([
    rispondi(),
    supabase.from("v_ai_budget_today").select("daily_cap, residuo").eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_projects").select("id", { count: "exact", head: true }).eq("brand", BRAND),
  ]);

  const risposte = dom.risposte;
  const trova = (id: string) => risposte.find((r) => r.id === id);
  const budget = budRes.data as { daily_cap: number; residuo: number } | null;
  const progetti = progRes.count ?? 0;

  // In cima ciò che sta costando adesso: le domande che rispondono «male»,
  // poi quelle da guardare. Se non ce ne sono, si dice — non si riempie.
  const urgenti = risposte
    .filter((r) => r.stato === "male" || r.stato === "attenzione")
    .sort((a, b) => (b.pain - a.pain) || (a.stato === "male" ? -1 : 1))
    .slice(0, 3);
  const mancanti = risposte.filter((r) => r.stato === "manca").length;

  // Lo stato sotto ogni card viene dai dati veri: una card che dichiara un
  // numero è un motivo per aprirla, un bottone muto no.
  const tools: ToolForte[] = [
    {
      href: "/domande", icon: "?", kicker: "IL PUNTO D'INGRESSO",
      titolo: "Domande",
      sub: "Sto guadagnando, quanto posso ancora spendere oggi, quale inserzione stacco. Le risposte, non le dashboard.",
      stato: urgenti.length
        ? `${urgenti.length} da guardare adesso${mancanti ? ` · ${mancanti} dati mancanti` : ""}`
        : mancanti ? `Tutto a posto · ${mancanti} dati mancanti` : "Tutto a posto",
    },
    {
      href: "/studio", icon: "▶", kicker: "FABBRICA CREATIVA", badge: "TOOL A PARTE",
      titolo: "Studio",
      sub: "Dall'angolo alla clip montata: flow di vendita, avatar coerente, voce unica, pacchetto di montaggio.",
      stato: budget && Number(budget.daily_cap) > 0
        ? `${progetti} ad in lavorazione · ${eur.format(Number(budget.residuo))} di budget oggi`
        : `${progetti} ad in lavorazione · budget AI a zero: le generazioni non partono`,
    },
    {
      href: "/trackem/ads", icon: "◎", kicker: "CONTROL TOWER",
      titolo: "Verdetti inserzioni",
      sub: "Scala, tieni, modifica, stacca. Poisson invece dell'impressione del momento, e la leva diagnostica accanto.",
      stato: trova("ads")?.risposta ?? undefined,
    },
    {
      href: "/trackem/soglie", icon: "◴", kicker: "LA SOGLIA",
      titolo: "Fino a quanto posso pagare un ordine",
      sub: "CPA target e CPA break-even, normalizzati per ordine acquisito: la resa della consegna è dentro il numero.",
      stato: trova("cpa")?.risposta ?? undefined,
    },
    {
      href: "/piano/simulatore", icon: "◱", kicker: "PRIMA DI SCALARE",
      titolo: "Simulatore cassa & stock",
      sub: "Alzi la spesa e vedi dove finisci: quando resti senza pezzi, quando resti senza cassa, quanto serve riordinare.",
      stato: trova("stock")?.risposta ?? "Nessun dato di magazzino: la simulazione parte dai tuoi numeri",
    },
    {
      href: "/hermes", icon: "◈", kicker: "ORCHESTRATORE",
      titolo: "Hermes",
      sub: "Gli dai un obiettivo, sceglie area e agente, esegue davvero e registra run, costo ed errore reale.",
      stato: trova("adesso")?.risposta ?? undefined,
    },
    {
      href: "/tools", icon: "✦", kicker: "CATALOGO",
      titolo: "Tools",
      sub: "Applicazioni dedicate, non chat: script UGC e VSL, copy pagina, ricerca angle, script call COD, diagnosi margine.",
      stato: `${TOOLS.length} tool in ${TOOL_CATEGORIES.length} categorie`,
    },
    {
      href: "/bibbia", icon: "❖", kicker: "FONTE DI VERITÀ",
      titolo: "Bibbia del brand",
      sub: "Prodotto, avatar, competitor, strategia, art direction. Ogni agente legge da qui prima di scrivere.",
      stato: "Le sezioni bloccate cambiano solo con la tua approvazione",
    },
  ];

  return (
    <div className="shell">
      <Sidebar active="Panoramica" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Panoramica</span></div>
        </div>

        <div className="hm-hero">
          <div className="hm-greet">{saluto()}, {nome}</div>
          <h1 className="hm-titolo">Cosa apriamo?</h1>
          <p className="hm-sub">
            Jarvis è tante pagine. Questa ne mette davanti poche: quello che ti sta costando adesso,
            i tool che rendono, e tutto il resto diviso per <b>cosa stai facendo</b> — non per dove
            sta il codice.
          </p>
        </div>

        {urgenti.length > 0 ? (
          <section className="hm-urg">
            <div className="hm-urg-h">
              <span className="hm-urg-tit">Adesso</span>
              <Link className="day-link" href="/domande">tutte le domande →</Link>
            </div>
            <div className="hm-urg-lista">
              {urgenti.map((r) => (
                <Link className={`hm-urg-card ${r.stato}`} key={r.id} href={r.dove?.href ?? "/domande"}>
                  <span className="hm-urg-ic">{r.stato === "male" ? "✕" : "!"}</span>
                  <span className="hm-urg-dom">{r.domanda}</span>
                  <b className="hm-urg-ris">{r.risposta}</b>
                  {r.azione && <span className="hm-urg-az">{r.azione}</span>}
                  <span className="hm-urg-dove">{r.dove?.label ?? "Domande"} →</span>
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <section className="hm-urg">
            <div className="hm-urg-h"><span className="hm-urg-tit">Adesso</span></div>
            <p className="sim-note">
              Nessuna domanda in rosso: niente ti sta costando soldi in questo momento.
              {mancanti > 0 && <> Restano <b>{mancanti} dati mancanti</b>: finché mancano, quelle
                domande non ricevono una stima — <Link className="day-link" href="/domande">si abilitano qui</Link>.</>}
            </p>
          </section>
        )}

        <section className="hm-sez">
          <HomeSlider tools={tools} />
        </section>

        <section className="hm-sez">
          <h2 className="hm-h2">Tutto il resto</h2>
          <div className="hm-gruppi">
            {GRUPPI.map((g) => (
              <div className="hm-gruppo" key={g.titolo}>
                <div className="hm-gruppo-h">
                  <span className="hm-gruppo-ic">{g.ic}</span>
                  <div>
                    <b>{g.titolo}</b>
                    <span>{g.sub}</span>
                  </div>
                </div>
                <div className="hm-btns">
                  {g.bottoni.map((b) => (
                    <Link className="hm-btn" key={b.href} href={b.href}>
                      <b>{b.label}</b>
                      <span>{b.nota}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
