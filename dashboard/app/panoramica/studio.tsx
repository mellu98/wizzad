import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";
import { leggiBudget } from "@/lib/studio/budget";
import HomeSlider, { type ToolForte } from "@/components/HomeSlider";
import { tradutt } from "@/lib/i18n/attiva";

// La panoramica di chi ha SOLO lo Studio.
//
// Stessa pagina, altra bussola: qui le domande giuste non sono «sto
// guadagnando?» ma «posso generare adesso, cosa me lo impedisce, cosa ho
// prodotto». Mostrare CPA e verdetti a chi non ha il modulo numeri non è
// completezza — è una home che parla d'altro.
//
// La struttura è la stessa della home piena (urgenze → tool forti → il resto)
// perché la GERARCHIA è giusta per chiunque: prima ciò che blocca, poi dove si
// lavora. Cambia cosa riempie le caselle, non la forma.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

type Urgenza = {
  stato: "male" | "attenzione";
  domanda: string; risposta: string; azione: string;
  href: string; dove: string;
};

export async function datiPanoramicaStudio(BRAND: string) {
  const supabase = getServerSupabase();
  const da7 = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const [budget, intRes, claudeRes, jobRes, jobKoRes, progRes, batchRes, avRes] = await Promise.all([
    leggiBudget(),
    supabase.from("integration_settings").select("connector").eq("brand", BRAND),
    supabase.from("claude_keys").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("is_active", true),
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).eq("brand", BRAND).gte("created_at", da7),
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("status", "error").gte("created_at", da7),
    supabase.from("studio_projects").select("id, status").eq("brand", BRAND),
    supabase.from("studio_static_batches").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("stato", "in_corso"),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND),
  ]);

  const connettori = new Set(((intRes.data as { connector: string }[]) ?? []).map((r) => r.connector));
  const progetti = ((progRes.data as { id: number; status: string }[]) ?? []);
  const avatars = ((avRes.data as { id: number; name: string; reference_urls: string[] | null }[]) ?? []);
  const senzaVolto = avatars.filter((a) => !(a.reference_urls ?? []).length);

  // Le urgenze: solo ciò che BLOCCA una generazione o ne ha già bruciata una.
  // L'ordine è il costo: prima ciò che impedisce di lavorare adesso.
  const urgenti: Urgenza[] = [];
  if (budget.daily_cap <= 0) {
    urgenti.push({
      stato: "male", domanda: "Posso generare adesso?",
      risposta: "No: il budget AI giornaliero è a zero.",
      azione: "Imposta il tetto e le generazioni partono.",
      href: "/studio/motori", dove: "Motori e budget",
    });
  } else if (budget.saldo !== null && budget.saldo <= 0) {
    urgenti.push({
      stato: "male", domanda: "Posso generare adesso?",
      risposta: "No: i crediti sono finiti.",
      azione: "Ricarica e riparti da dove eri.",
      href: "/crediti", dove: "Crediti",
    });
  }
  if (!connettori.has("kie") && budget.saldo === null) {
    urgenti.push({
      stato: "male", domanda: "Con che motore genero?",
      risposta: "Manca la chiave KIE: immagini e clip non partono.",
      azione: "Incolla la tua chiave e verifica la connessione.",
      href: "/integrazioni/kie", dove: "Integrazioni → KIE",
    });
  }
  if (!(claudeRes.count ?? 0) && !connettori.has("claude")) {
    urgenti.push({
      stato: "attenzione", domanda: "Chi mi scrive il copy?",
      risposta: "Manca la chiave Claude: niente flow, niente adattamenti.",
      azione: "Aggiungi la chiave in Integrazioni → Claude.",
      href: "/integrazioni/claude", dove: "Integrazioni → Claude",
    });
  }
  if ((jobKoRes.count ?? 0) > 0) {
    urgenti.push({
      stato: "attenzione", domanda: "Sto buttando generazioni?",
      risposta: `${jobKoRes.count} fallite negli ultimi 7 giorni.`,
      azione: "Aprile in libreria: l'errore reale è sulla card.",
      href: "/studio/libreria", dove: "Libreria",
    });
  }
  if (senzaVolto.length) {
    urgenti.push({
      stato: "attenzione", domanda: "Il volto regge fra le clip?",
      risposta: `${senzaVolto.length === 1 ? `«${senzaVolto[0].name}» è` : `${senzaVolto.length} avatar sono`} senza foto di riferimento.`,
      azione: "Senza ritratti bloccati, il volto cambia a ogni generazione.",
      href: "/studio/avatar", dove: "Avatar",
    });
  }

  return {
    budget, urgenti,
    generazioni7g: jobRes.count ?? 0,
    fallite7g: jobKoRes.count ?? 0,
    progetti: progetti.length,
    inLavorazione: progetti.filter((p) => p.status === "producing").length,
    lottiInCorso: batchRes.count ?? 0,
    avatars: avatars.length,
  };
}

export async function PanoramicaStudio({
  d, saluto, nome,
}: { d: Awaited<ReturnType<typeof datiPanoramicaStudio>>; saluto: string; nome: string }) {
  const t = await tradutt();
  const tools: ToolForte[] = [
    {
      href: "/studio", icon: "▶", kicker: "FABBRICA CREATIVA",
      titolo: "Studio",
      sub: "Dall'angolo alla clip montata: flow di vendita, avatar coerente, voce unica, pacchetto di montaggio.",
      stato: `${d.progetti} progetti · ${d.inLavorazione} in lavorazione`,
    },
    {
      href: "/studio/statiche", icon: "▦", kicker: "IN BLOCCO",
      titolo: "Statiche",
      sub: "Da ad che già funzionano: riferimenti × lingue × varianti, col costo dichiarato prima di partire.",
      stato: d.lottiInCorso ? `${d.lottiInCorso} lotti in corso` : "Nessun lotto in corso",
    },
    {
      href: "/studio/avatar", icon: "◉", kicker: "IL VOLTO",
      titolo: "Avatar",
      sub: "Un personaggio è un record con le sue foto, allegate a ogni generazione: è così che il volto non cambia.",
      stato: `${d.avatars} avatar`,
    },
    {
      href: "/studio/libreria", icon: "▤", kicker: "TUTTO IL MATERIALE",
      titolo: "Libreria",
      sub: "Ogni immagine, clip e voce mai generata — più quelle caricate dal computer. Con prompt e costo reale.",
      stato: d.fallite7g
        ? `${d.generazioni7g} generazioni negli ultimi 7 giorni · ${d.fallite7g} fallite`
        : `${d.generazioni7g} generazioni negli ultimi 7 giorni`,
    },
    {
      href: "/tools", icon: "✦", kicker: "CATALOGO",
      titolo: "Tools",
      sub: "Script UGC e VSL, hook, copy pagina, ricerca angle: applicazioni dedicate, non chat.",
      stato: "Scrittura e ricerca, a millesimi",
    },
    {
      href: "/bibbia", icon: "❖", kicker: "FONTE DI VERITÀ",
      titolo: "Bibbia del brand",
      sub: "Prodotto, avatar, angle, art direction: quello che l'AI legge prima di scrivere qualunque cosa.",
      stato: "Più è piena, meno il copy è generico",
    },
  ];

  const GRUPPI = [
    {
      titolo: "Produrre", ic: "✦", sub: "Dove nasce il materiale che poi va in campagna.",
      bottoni: [
        { label: "Studio", href: "/studio", nota: "La fabbrica creativa: ads, avatar, clip, montaggio" },
        { label: "Statiche in blocco", href: "/studio/statiche", nota: "Riferimenti × lingue × varianti" },
        { label: "Tools", href: "/tools", nota: "Catalogo: copy, script, ricerca" },
        { label: "Bibbia del brand", href: "/bibbia", nota: "La verità strategica: prodotto, avatar, angle" },
      ],
    },
    {
      titolo: "Sistema", ic: "⇄", sub: "Chiavi, motori e collegamenti.",
      bottoni: [
        { label: "Integrazioni", href: "/integrazioni", nota: "Claude, KIE, ElevenLabs, Higgsfield" },
        { label: "Motori e budget", href: "/studio/motori", nota: "Con quale motore genera lo Studio, e quanto può spendere" },
        { label: "Collegamenti MCP", href: "/integrazioni/mcp", nota: "Il tuo Claude entra dentro Jarvis" },
        { label: "Impostazioni", href: "/impostazioni", nota: "Account, persone, brand, lingua" },
      ],
    },
  ];

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t(saluto)}, {nome}</div>
        <h1 className="hm-titolo">{t("Cosa produciamo?")}</h1>
        <p className="hm-sub">
          Questa home risponde a tre cose: <b>posso generare adesso</b>, cosa me lo impedisce,
          e cosa ho prodotto. {d.budget.daily_cap > 0 && (
            <>Oggi restano <b>{eur.format(d.budget.residuo)}</b> di budget generativo.</>
          )}
        </p>
      </div>

      {d.urgenti.length > 0 ? (
        <section className="hm-urg">
          <div className="hm-urg-h"><span className="hm-urg-tit">{t("Adesso")}</span></div>
          <div className="hm-urg-lista">
            {d.urgenti.slice(0, 3).map((r) => (
              <Link className={`hm-urg-card ${r.stato}`} key={r.href} href={r.href}>
                <span className="hm-urg-ic">{r.stato === "male" ? "✕" : "!"}</span>
                <span className="hm-urg-dom">{t(r.domanda)}</span>
                <b className="hm-urg-ris">{r.risposta}</b>
                <span className="hm-urg-az">{r.azione}</span>
                <span className="hm-urg-dove">{r.dove} →</span>
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <section className="hm-urg">
          <div className="hm-urg-h"><span className="hm-urg-tit">{t("Adesso")}</span></div>
          <p className="sim-note">
            Niente ti blocca: chiavi a posto, budget disponibile, nessuna generazione fallita
            di recente. Si produce.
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
                <div><b>{g.titolo}</b><span>{g.sub}</span></div>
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
    </>
  );
}
