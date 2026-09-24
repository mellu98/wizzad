import Link from "next/link";
import StudioNewProject from "@/components/StudioNewProject";
import StudioCartelle, { CartellaAzioni } from "@/components/StudioCartelle";
import StudioProjectDelete from "@/components/StudioProjectDelete";
import { stileById } from "@/lib/studio/styles";
import { getServerSupabase } from "@/lib/supabase";
import { statoAd, contaScene } from "@/lib/studio/stato-ad";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { tradutt } from "@/lib/i18n/attiva";
import Testata from "@/components/Testata";
import OnboardingPercorso from "@/components/OnboardingPercorso";
import { percorsoOnboarding } from "@/lib/onboarding";
import StudioPartenza from "@/components/StudioPartenza";
import Scorrimento from "@/components/Scorrimento";
import CasisticaCard from "@/components/CasisticaCard";
import { GRUPPI, delGruppo } from "@/lib/studio/casistiche";
import { STRUMENTI } from "@/lib/studio/strumenti";
import { statoCollegamenti } from "@/lib/studio/prontezza";
import IdeeProssimaAd, { type AdHome, type ConcorrenteHome } from "@/components/IdeeProssimaAd";
import { angoliDalBanco } from "@/lib/studio/idee";
import { durata } from "@/lib/adlibrary/conti";

export const dynamic = "force-dynamic";

type Progetto = { id: number; name: string; angle: string | null; status: string; created_at: string; style: string | null; folder_id: number | null; aspect_ratio: string | null; bozza_percorso: string | null; bozza: { passo?: number } | null; tipo?: string | null };
type Cartella = { id: number; name: string; bibbia_mode: string };
type Avatar = { id: number; name: string; conFoto: boolean };

// Dove si apre un progetto. Una bozza di percorso riporta AL PASSO lasciato,
// non allo Storyboard vuoto: aprirla lì farebbe credere che il percorso non
// abbia fatto niente, mentre set e inquadrature sono già pagati. Il TIPO dice
// il resto: una native torna nella sua pagina, una traduzione nell'editor.
const hrefProgetto = (p: Progetto) =>
  p.bozza_percorso ? `/studio/nuovo/${p.bozza_percorso}?bozza=${p.id}`
    : p.tipo === "nativa" ? `/studio/native?p=${p.id}`
    : p.tipo === "traduzione" ? `/studio/${p.id}/editor`
    : `/studio/${p.id}`;

// Gli strumenti che si usano da soli, fissati sotto il riquadro di partenza:
// sono i gesti di un minuto (trascrivo, faccio una voce, pulisco un audio) e
// non devono passare da un catalogo per essere trovati.
const RAPIDI = [
  ...STRUMENTI.filter((s) => ["trascrivi", "voce", "effetti", "isola", "cambia-voce"].includes(s.id))
    .map((s) => ({ href: `/studio/strumenti/${s.id}`, icona: s.icona, nome: s.titolo.replace(/\s*\(.*\)$/, "") })),
  { href: "/studio/genera", icona: "✦", nome: "Genera un'immagine" },
  { href: "/studio/libreria", icona: "▤", nome: "La libreria" },
];

// La home dello Studio, dall'alto: da cosa parti (il gesto di oggi), cosa
// stavi facendo (le ads a metà), cosa si può fare (quattro righe a
// scorrimento), e in fondo tutte le ads con le cartelle. Budget, avatar e
// collegamenti hanno la loro pagina: qui si dice solo cosa manca, sulla card
// che ne ha bisogno.
export default async function StudioPage() {
  const t = await tradutt();
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const percorso = await percorsoOnboarding();
  const [progRes, cartRes, avRes, angRes, copRes, statoRes, linguaDelBrand, stato, refAdsRes, refBrandsRes] = await Promise.all([
    supabase.from("studio_projects").select("id, name, angle, status, created_at, style, folder_id, aspect_ratio, bozza_percorso, bozza, tipo").eq("brand", BRAND).order("id", { ascending: false }).limit(48),
    supabase.from("studio_folders").select("id, name, bibbia_mode").eq("brand", BRAND).order("created_at"),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND).order("id"),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle(),
    // Il primo frame di ogni progetto: la copertina. Un titolo dice come si
    // chiama un'ad, un fotogramma dice cos'è — e con dieci progetti aperti è
    // la differenza fra riconoscerli e riaprirli uno per uno.
    supabase.from("studio_scenes").select("project_id, idx, start_image_url")
      .eq("brand", BRAND).not("start_image_url", "is", null).order("idx"),
    // A che punto è ogni ad: lo stato si CALCOLA dai conteggi delle scene, non
    // si legge da `studio_projects.status` — quella colonna passa a `producing`
    // alla prima modifica e non si muove più, quindi un'ad completa e una
    // abbandonata alla scena 1 avevano la stessa etichetta.
    supabase.from("studio_scenes").select("project_id, speech, prompt, start_image_url, video_url, status")
      .eq("brand", BRAND),
    linguaBrand(BRAND),
    statoCollegamenti(BRAND),
    // Le ads dei concorrenti seguiti nel Brandtracker: la home propone quelle
    // da ricreare, in ordine di quanto sono provate.
    supabase.from("ref_ads").select("id, ref_brand_id, url, corpo, titolo, attiva, inizio_reale, fine_reale, prima_vista, ultima_vista, page_name, note")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(120),
    supabase.from("ref_brands").select("id, nome, relazione, categoria, library_url, attivo").eq("brand", BRAND),
  ]);

  // Gli angoli della Bibbia: si sceglie da lì quando non se ne scrive uno nuovo.
  // Dal banco si prendono le FRASI già scritte da ad (è quello che il campo
  // «angolo» vuole); una Bibbia scritta a righe libere ricade sulle righe.
  const banco = (angRes.data as { content: string | null } | null)?.content ?? "";
  const dalBanco = angoliDalBanco(banco).map((a) => a.frase ?? a.nome).filter((x) => x.length > 12 && x.length < 220);
  const angoliBibbia = [...new Set(dalBanco.length > 0 ? dalBanco :
    banco.split("\n")
      .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
  ].slice(0, 12);

  // Le idee per la prossima ad: concorrenti e loro ads, con la durata vera
  // (data di Meta quando c'è, avvistamenti altrimenti — e lo si dice).
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const refBrands = ((refBrandsRes.data as (ConcorrenteHome & { attivo: boolean | null })[]) ?? []).filter((b) => b.attivo !== false);
  const perRef = new Map(refBrands.map((b) => [b.id, b]));
  type RigaRefAd = { id: number; ref_brand_id: number | null; url: string | null; corpo: string | null; titolo: string | null; attiva: boolean | null;
    inizio_reale: string | null; fine_reale: string | null; prima_vista: string | null; ultima_vista: string | null; page_name: string | null; note: string | null };
  const adsHome: AdHome[] = ((refAdsRes.data as RigaRefAd[]) ?? []).map((a) => {
    const b = a.ref_brand_id ? perRef.get(a.ref_brand_id) : undefined;
    const d = durata({ ...a, attiva: a.attiva !== false }, oggi);
    return {
      id: a.id, relazione: b?.relazione ?? null, giorni: d.giorni, certa: d.certa, attiva: a.attiva !== false,
      corpo: a.corpo, url: a.url, marca: b?.nome ?? a.page_name ?? "Concorrente", titolo: a.titolo, nota: d.nota,
    };
  }).filter((a) => a.relazione !== null);

  const progetti = (progRes.data as Progetto[]) ?? [];
  const cartelle = (cartRes.data as Cartella[]) ?? [];
  // I gruppi: ogni cartella coi suoi progetti, e in coda quelli senza.
  const gruppi: { cartella: Cartella | null; progetti: Progetto[] }[] = [
    ...cartelle.map((c) => ({ cartella: c as Cartella | null, progetti: progetti.filter((p) => p.folder_id === c.id) })),
    { cartella: null, progetti: progetti.filter((p) => p.folder_id == null) },
  ].filter((g) => g.cartella !== null || g.progetti.length > 0 || cartelle.length === 0);
  // La copertina di ogni progetto: il frame della sua PRIMA scena. Le righe
  // arrivano ordinate per idx, quindi la prima che si incontra è quella
  // giusta — e le successive non la sovrascrivono.
  // Lo stato di ogni ad, calcolato dalle sue scene.
  const perProgetto = new Map<number, Parameters<typeof contaScene>[0]>();
  for (const s of ((statoRes.data as ({ project_id: number } & Parameters<typeof contaScene>[0][number])[]) ?? [])) {
    const arr = perProgetto.get(s.project_id) ?? [];
    arr.push(s);
    perProgetto.set(s.project_id, arr);
  }
  const statoDi = (id: number) => statoAd(contaScene(perProgetto.get(id) ?? []));

  const copertine = new Map<number, string>();
  for (const r of ((copRes.data as { project_id: number; start_image_url: string | null }[]) ?? [])) {
    if (r.start_image_url && !copertine.has(r.project_id)) copertine.set(r.project_id, r.start_image_url);
  }
  // Gli stili degli ultimi otto progetti: serve a far vedere che ti stai
  // ripetendo. Il vantaggio di questi formati è il contrasto nel feed, e nel
  // momento in cui il feed impara il tuo stile quel vantaggio è finito. Otto
  // e non tutti: quello che hai fatto sei mesi fa non conta più.
  const recenti: Record<string, number> = {};
  for (const p of progetti.slice(0, 8)) {
    if (p.style) recenti[p.style] = (recenti[p.style] ?? 0) + 1;
  }
  const avatarRows = (avRes.data as { id: number; name: string; reference_urls: string[] }[]) ?? [];
  const avatars: Avatar[] = avatarRows.map((a) => ({ id: a.id, name: a.name, conFoto: (a.reference_urls?.length ?? 0) > 0 }));

  // Le ads a metà, dalla più recente: è quello che una persona che torna
  // cerca per primo. Una finita non si «riprende», e una native o una
  // traduzione non hanno un passo successivo da mostrare qui.
  const aMeta = progetti.filter((p) => p.bozza_percorso
    || (p.tipo !== "nativa" && p.tipo !== "traduzione" && statoDi(p.id).peso !== "ok")).slice(0, 8);

  return (
    <>
      <Testata titolo={t("Che ad facciamo oggi?")} aiuto={<><b>{t("Dall'idea alla clip montata, senza uscire da qui")}</b>{" — "}{t("Incolla quello che hai in mano — un testo, il link di un video, il nome di un concorrente — e ti porto nel percorso giusto. Sotto trovi le ads a metà e tutto quello che si può fare, diviso per punto di partenza.")}</>} />

      {/* Il sentiero di avvio: si accende dai dati e sparisce da solo a
          percorso completo. Sta sopra tutto perché per un account nuovo È
          la pagina — chi ha già finito il percorso non lo vede mai. */}
      <OnboardingPercorso percorso={percorso} />

      {/* Il gesto di oggi: si parte da quello che si ha in mano, non da un
          catalogo di strumenti. Le regole di dove porta sono pure e provate
          (`lib/studio/partenza.ts`). */}
      <StudioPartenza stato={stato} lingua={linguaDelBrand} />

      <nav className="sth-rapidi" aria-label="Strumenti rapidi">
        {RAPIDI.map((r) => (
          <Link key={r.href} href={r.href} className="sth-rapido"><span aria-hidden="true">{r.icona}</span>{r.nome}</Link>
        ))}
        <Link href="/studio/strumenti" className="sth-rapido sth-tutti">Tutti gli strumenti →</Link>
      </nav>

      {/* Le ads a metà: il fotogramma per riconoscerle, lo stato per sapere
          cosa manca. La lista completa, con le cartelle, sta in fondo. */}
      {aMeta.length > 0 && (
        <Scorrimento titolo={t("Riprendi da dove eri")} etichetta={t("Ads da riprendere")}
          azione={<a className="sth-link" href="#le-tue-ads">{t("Tutte le ads")} ↓</a>}>
          {aMeta.map((p) => {
            const st = stileById(p.style);
            const sa = statoDi(p.id);
            return (
              <Link role="listitem" key={p.id} href={hrefProgetto(p)} className="sth-ripr">
                <span className="sth-ripr-cop">
                  {copertine.has(p.id)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={copertine.get(p.id)} alt="" loading="lazy" />
                    : <span className="sth-ripr-vuoto" aria-hidden="true">{st.icon}</span>}
                </span>
                <span className="sth-ripr-corpo">
                  <b>{p.name}</b>
                  <span className={`sth-ripr-stato st-${p.bozza_percorso ? "corso" : sa.peso}`}>
                    {p.bozza_percorso ? `Bozza · passo ${p.bozza?.passo ?? 1}` : `${sa.label}${sa.mancano > 0 ? ` · ${sa.mancano}` : ""}`}
                  </span>
                  {!p.bozza_percorso && (
                    <span className="sth-ripr-barra" role="progressbar" aria-valuenow={sa.avanzamento} aria-valuemin={0} aria-valuemax={100} aria-label={`${sa.avanzamento}% fatto`}>
                      <i style={{ width: `${sa.avanzamento}%` }} />
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </Scorrimento>
      )}

      {/* Le idee: gli angoli più forti della Bibbia e le ads dei concorrenti
          che reggono da più tempo, ognuna col gesto che la trasforma nella
          nostra. Le regole di scelta sono pure (`lib/studio/idee.ts`). */}
      <IdeeProssimaAd banco={banco} ads={adsHome} concorrenti={refBrands} />

      {/* Le parti divise: una riga per punto di partenza. Ogni card dice se
          si può partire adesso; se manca qualcosa, porta a sistemarlo. */}
      {GRUPPI.map((g, i) => (
        <Scorrimento key={g.id} titolo={g.titolo} nota={g.nota} etichetta={g.titolo}
          azione={i === 0 ? <Link className="sth-link" href="/studio/crea">{t("Tutto, coi dettagli")} →</Link> : undefined}>
          {delGruppo(g.id).map((c) => <CasisticaCard key={c.id} c={c} stato={stato} misura="breve" />)}
        </Scorrimento>
      ))}

      <section id="le-tue-ads" className="sth-tutte">
        <div className="panel">
          <div className="panel-head">
            <h3>{t("Le tue ads")}</h3>
            <span className="crt-head-destra">
              <StudioCartelle />
              <StudioNewProject avatars={avatars} angoli={angoliBibbia} cartelle={cartelle.map((c) => ({ id: c.id, name: c.name }))} recenti={recenti} linguaBrand={linguaDelBrand} />
            </span>
          </div>
          {progetti.length === 0 ? (
            <p className="tk-muted">
              {t("Nessuna ad in lavorazione. Premi ＋ Nuova ad: scegli il formato (UGC, Skeleton, Claymation, Podcast…), l'angolo, l'avatar — e il progetto parte già con i suoi beat.")}
            </p>
          ) : (
            <>
              {gruppi.map((g) => (
                <div className="crt-gruppo" key={g.cartella?.id ?? "senza"}>
                  <div className="crt-gruppo-h">
                    <b>🗂 {g.cartella ? g.cartella.name : t("Senza cartella")}</b>
                    <span className="tk-muted">{g.progetti.length} {g.progetti.length === 1 ? t("progetto") : t("progetti")}</span>
                    {g.cartella && (
                      <>
                        <span className={`crt-bibbia ${g.cartella.bibbia_mode === "propria" ? "propria" : ""}`}>
                          {g.cartella.bibbia_mode === "propria" ? t("❖ Bibbia propria") : t("❖ Bibbia del brand")}
                        </span>
                        <CartellaAzioni id={g.cartella.id} nome={g.cartella.name} bibbiaPropria={g.cartella.bibbia_mode === "propria"} />
                      </>
                    )}
                  </div>
                  {g.progetti.length === 0 ? (
                    <p className="tk-muted" style={{ fontSize: 12 }}>{t("Vuota: assegna un progetto dalla sua pagina, o creane uno nuovo qui dentro.")}</p>
                  ) : (
                    <div className="st-grid">
                      {g.progetti.map((p) => {
                        const st = stileById(p.style);
                        return (
                          <div key={p.id} className="st-card-wrap">
                            {/* Una bozza di percorso riporta AL PASSO lasciato,
                                non allo Storyboard vuoto: aprirla li' farebbe
                                credere che il percorso non abbia fatto niente,
                                mentre set e inquadrature sono gia' pagati. */}
                            {/* Il TIPO dice dove si apre: una native torna
                                nella sua pagina (copy e foto), una traduzione
                                nell'editor, un'ad nello Storyboard. */}
                            <Link className={`st-card ${p.bozza_percorso ? "st-bozza" : ""}`} href={hrefProgetto(p)}>
                              {/* La copertina: il primo frame dell'ad. Senza,
                                  resta il segno dello stile — mai un'immagine
                                  finta al posto di una che non c'è.

                                  La forma è quella VERA del progetto: un'ad
                                  9:16 si vede verticale. Ritagliata in un
                                  rettangolo largo uguale per tutti si perdeva
                                  proprio l'informazione che serve a
                                  riconoscerla in mezzo alle altre. */}
                              <div className={`st-card-prev ${copertine.has(p.id) ? "con" : ""}`}
                                style={{ "--ar": (p.aspect_ratio ?? "9:16").replace(":", " / ") } as React.CSSProperties}>
                                {copertine.has(p.id)
                                  // eslint-disable-next-line @next/next/no-img-element
                                  ? <img src={copertine.get(p.id)} alt="" loading="lazy" />
                                  : <span className="st-card-vuoto">{st.icon}</span>}
                                {p.bozza_percorso && (
                                  <span className="st-card-status st-bozza-tag">
                                    Bozza · passo {p.bozza?.passo ?? 1} · riprendi
                                  </span>
                                )}
                                {!p.bozza_percorso && p.tipo === "nativa" && (
                                  <span className="st-card-status st-2">{t("Native · copy e foto")}</span>
                                )}
                                {!p.bozza_percorso && p.tipo === "traduzione" && (
                                  <span className="st-card-status st-2">{t("Traduzione · editor")}</span>
                                )}
                                {!p.bozza_percorso && p.tipo !== "nativa" && p.tipo !== "traduzione" && (() => {
                                  const sa = statoDi(p.id);
                                  return (
                                    <span className={`st-card-status st-${sa.peso}`}
                                      title={sa.mancano > 0 ? `${sa.mancano} scene al passo successivo · ${sa.avanzamento}% fatto` : `${sa.avanzamento}% fatto`}>
                                      {sa.label}{sa.mancano > 0 ? ` · ${sa.mancano}` : ""}
                                    </span>
                                  );
                                })()}
                              </div>
                              <b>{p.name}</b>
                              <em>{p.angle ?? st.nome}</em>
                              <span className="st-card-stile">{st.icon} {st.nome}</span>
                            </Link>
                            <StudioProjectDelete id={p.id} nome={p.name} />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </section>

    </>
  );
}
