import Link from "next/link";
import StudioNewProject from "@/components/StudioNewProject";
import StudioCartelle, { CartellaAzioni } from "@/components/StudioCartelle";
import StudioProjectDelete from "@/components/StudioProjectDelete";
import { stileById } from "@/lib/studio/styles";
import { getServerSupabase } from "@/lib/supabase";
import { statoProvider } from "@/lib/studio/providers";
import { diagnosiStudio } from "@/lib/studio/diagnosi";
import { avvisiStudio } from "@/lib/studio/avvisi";
import { statoAd, contaScene } from "@/lib/studio/stato-ad";
import { brandAttivo } from "@/lib/brand";
import { tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Budget = { daily_cap: number; residuo: number; speso: number };
type Progetto = { id: number; name: string; angle: string | null; status: string; created_at: string; style: string | null; folder_id: number | null; aspect_ratio: string | null };
type Cartella = { id: number; name: string; bibbia_mode: string };
type Avatar = { id: number; name: string };
type Job = { id: number; kind: string; status: string; error: string | null; cost_actual: number | null; cost_estimate: number; created_at: string };

// «2 h fa» invece di una data intera: in una lista di avvisi conta la
// distanza da adesso, non il giorno esatto.
function quandoBreve(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60_000));
  if (min < 1) return "ora";
  if (min < 60) return `${min} min fa`;
  const ore = Math.round(min / 60);
  if (ore < 24) return `${ore} h fa`;
  const g = Math.round(ore / 24);
  return g === 1 ? "ieri" : `${g} g fa`;
}

// La prima schermata dello Studio: le ads in lavorazione. Budget, avatar e
// collegamenti hanno la loro pagina — stavano tutti impilati qui e per
// arrivare ai progetti si scorreva mezzo schermo di impostazioni.
export default async function StudioPage() {
  const t = await tradutt();
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  // La settimana parte da lunedì: è la settimana di chi lavora, non sette
  // giorni all'indietro da adesso.
  const lunedi = new Date();
  lunedi.setHours(0, 0, 0, 0);
  lunedi.setDate(lunedi.getDate() - ((lunedi.getDay() + 6) % 7));

  const [budRes, progRes, cartRes, avRes, jobRes, keyRes, prov, angRes, diag, avvisi, sceneRes, copRes, statoRes, assetRes, settRes] = await Promise.all([
    supabase.from("v_ai_budget_today").select("daily_cap, residuo, speso").eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_projects").select("id, name, angle, status, created_at, style, folder_id, aspect_ratio").eq("brand", BRAND).order("id", { ascending: false }).limit(48),
    supabase.from("studio_folders").select("id, name, bibbia_mode").eq("brand", BRAND).order("created_at"),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND).order("id"),
    supabase.from("studio_jobs").select("id, kind, status, error, cost_actual, cost_estimate, created_at").eq("brand", BRAND).order("id", { ascending: false }).limit(10),
    supabase.from("mcp_keys").select("id, revoked").eq("brand", BRAND),
    statoProvider(),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle(),
    diagnosiStudio(),
    avvisiStudio(),
    // I passi veri: c'è del copy scritto? un frame? una clip?
    supabase.from("studio_scenes").select("id", { count: "exact", head: true }).eq("brand", BRAND).not("speech", "is", null),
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
    supabase.from("studio_assets").select("kind").eq("brand", BRAND).eq("source", "generated").limit(500),
    // La settimana vera: le generazioni riuscite, giorno per giorno.
    supabase.from("studio_jobs").select("created_at, status, kind").eq("brand", BRAND).gte("created_at", lunedi.toISOString()),
  ]);

  // Gli angoli della Bibbia: si sceglie da lì quando non se ne scrive uno nuovo.
  const angoliBibbia = [...new Set(
    (((angRes.data as { content: string | null } | null)?.content ?? "")
      .split("\n")
      .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
  )].slice(0, 12);

  const b = (budRes.data as Budget | null) ?? { daily_cap: 0, residuo: 0, speso: 0 };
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
  const avatars: Avatar[] = avatarRows.map((a) => ({ id: a.id, name: a.name }));
  const conFoto = avatarRows.filter((a) => (a.reference_urls?.length ?? 0) > 0).length;
  const jobs = (jobRes.data as Job[]) ?? [];
  const chiaviAttive = ((keyRes.data as { revoked: boolean }[]) ?? []).filter((k) => !k.revoked).length;

  // ── I passi veri, letti dai fatti ────────────────────────────────────────
  // Non punti esperienza: la distanza fra dove sei e un'ad montata. Quando
  // dice «fatto» è successo davvero, perché viene dai dati.
  const assets = (assetRes.data as { kind: string }[]) ?? [];
  const conImmagini = assets.filter((a) => a.kind !== "video" && a.kind !== "audio").length;
  const conClip = assets.filter((a) => a.kind === "video").length;
  const conCopy = sceneRes.count ?? 0;
  const passi = [
    { id: "avatar", label: t("Crea un avatar"), nota: t("Il volto ricorrente: senza foto cambia a ogni clip"), fatto: conFoto > 0, href: "/studio/avatar" },
    { id: "progetto", label: t("Apri un'ad"), nota: t("Formato, angolo, flow di vendita"), fatto: progetti.length > 0, href: "/studio" },
    { id: "copy", label: t("Scrivi il copy"), nota: t("Nella Lavagna: da un riferimento, dal tuo testo o da un framework"), fatto: conCopy > 0, href: "/studio/framework" },
    // Il passo porta DOVE si fa: sull'ad più recente, non su questa stessa
    // pagina — un link che ricarica la home non è un passo, è un giro a vuoto.
    { id: "frame", label: t("Genera un frame"), nota: t("È lo start della clip: tiene volto e inquadratura"), fatto: conImmagini > 0, href: progetti[0] ? `/studio/${progetti[0].id}` : "/studio" },
    { id: "clip", label: t("Genera una clip"), nota: t("Dall'immagine al video, con la voce coerente"), fatto: conClip > 0, href: progetti[0] ? `/studio/${progetti[0].id}` : "/studio/libreria" },
  ];
  const fatti = passi.filter((p) => p.fatto).length;
  const mancano = passi.length - fatti;
  const daFermare = avvisi.filter((a) => a.gravita === "ferma").length;

  const GIORNI = ["D", "L", "M", "M", "G", "V", "S"];
  const settJobs = (settRes.data as { created_at: string; status: string; kind: string }[]) ?? [];
  const settimana = Array.from({ length: 7 }, (_, i) => {
    const g = new Date(lunedi); g.setDate(lunedi.getDate() + i);
    const dopo = new Date(g); dopo.setDate(g.getDate() + 1);
    return {
      iniziale: GIORNI[g.getDay()],
      n: settJobs.filter((j) => {
        const q = new Date(j.created_at);
        return j.status === "done" && q >= g && q < dopo;
      }).length,
      oggi: g.toDateString() === new Date().toDateString(),
    };
  });
  const generateSettimana = settimana.reduce((n, g) => n + g.n, 0);
  const clipSettimana = settJobs.filter((j) => j.status === "done" && j.kind === "video").length;

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t("Dall'angolo alla clip montata, senza uscire da qui")}</div>
        <h1 className="hm-titolo">{t("Le tue ads")}</h1>
        <p className="hm-sub">
          {t("Ogni ad è un progetto: si sceglie il flow di vendita, si scrive il copy nella Lavagna, si generano i frame e le clip, si fa una voce unica per tutta l'ad e si esce con un progetto di montaggio pronto.")}
        </p>
      </div>

      {/* ── I tre ingressi ─────────────────────────────────────────────── */}
      <div className="clh-ingressi" style={{ marginBottom: 14 }}>
        <StudioNewProject
          avatars={avatars} angoli={angoliBibbia}
          cartelle={cartelle.map((c) => ({ id: c.id, name: c.name }))}
          recenti={recenti}
          ingresso
        />
        <Link className="clh-ing clh-ing-acceso" href="/studio/framework">
          <span className="clh-ing-ic">◫</span>
          <span className="clh-ing-t">
            <b>{t("Parti da un framework")}</b>
            <em>{t("31 ad che hanno funzionato, scomposte sezione per sezione")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </Link>
        <Link className="clh-ing clh-ing-chiaro" href="/studio/genera">
          <span className="clh-ing-ic">✦</span>
          <span className="clh-ing-t">
            <b>{t("Genera un'immagine")}</b>
            <em>{t("Da zero, col prompt e basta: prova un'idea prima di farne un'ad")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </Link>
        <Link className="clh-ing clh-ing-chiaro" href="/studio/libreria">
          <span className="clh-ing-ic">▤</span>
          <span className="clh-ing-t">
            <b>{t("La libreria")}</b>
            <em>{t("Tutto il materiale generato, attraverso i progetti")}</em>
          </span>
          <span className="clh-ing-f">›</span>
        </Link>
      </div>

      {/* Perché non esce niente. Prima si scopriva solo dopo aver pagato
          l'attesa, leggendo la colonna errore dell'ultimo job. */}
      {diag.blocchi.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="dg-lista">
            {diag.blocchi.map((x) => (
              <div className={`dg ${x.gravita}`} key={x.titolo}>
                <span className="dg-ic">{x.gravita === "ferma" ? "✕" : "!"}</span>
                <div className="dg-txt">
                  <b>{x.titolo}</b>
                  <p>{x.motivo}</p>
                  <p className="dg-az">{x.azione}</p>
                </div>
                {x.href && <Link className="dg-vai" href={x.href}>{t("Sistema →")}</Link>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Dove sei: i passi veri, e la settimana vera ────────────────── */}
      <div className="clh-stato">
        {/* Finiti i primi passi il pannello cambia mestiere: cinque spunte
            tutte verdi non sono informazione, sono arredamento. Al loro posto
            gli avvisi veri — cosa è fallito, cosa sta girando, cosa aspetta
            te — in una lista che scorre dentro la stessa altezza. */}
        {mancano > 0 ? (
          <div className="clh-pannello">
            <div className="clh-p-head">
              <div>
                <span className="clh-p-eti">{t("i primi passi")}</span>
                <b>{`${mancano} ${mancano === 1 ? t("passo") : t("passi")} ${t("alla prima clip")}`}</b>
              </div>
              <span className="clh-p-conta">{fatti}<em> / {passi.length}</em></span>
            </div>
            <div className="clh-barra"><span style={{ width: `${(fatti / passi.length) * 100}%` }} /></div>
            <div className="clh-passi">
              {passi.map((p) => (
                <Link key={p.id} className={`clh-passo ${p.fatto ? "fatto" : ""}`} href={p.href}>
                  <span className="clh-passo-v">{p.fatto ? "✓" : "○"}</span>
                  <span className="clh-passo-t"><b>{p.label}</b><em>{p.nota}</em></span>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="clh-pannello">
            <div className="clh-p-head">
              <div>
                <span className="clh-p-eti">{t("avvisi")}</span>
                <b>{avvisi.length === 0
                  ? t("niente da segnalare")
                  : `${avvisi.length} ${avvisi.length === 1 ? t("cosa da sapere") : t("cose da sapere")}`}</b>
              </div>
              {daFermare > 0 && <span className="clh-p-conta clh-p-conta-ko">{daFermare}<em> {t("bloccanti")}</em></span>}
            </div>
            <div className="clh-avvisi">
              {avvisi.length === 0 ? (
                <p className="clh-avvisi-vuoto">
                  {t("Nessun avviso: niente è fallito, niente è in coda, niente aspetta te. Qui compare solo ciò che è successo davvero.")}
                </p>
              ) : avvisi.map((a) => {
                const riga = (
                  <>
                    <span className={`clh-av-ic ${a.gravita}`}>{a.gravita === "ferma" ? "✕" : a.gravita === "attenzione" ? "!" : "✓"}</span>
                    <span className="clh-av-t">
                      <b>{a.titolo}</b>
                      <em>{a.testo}</em>
                    </span>
                    {a.quando && <span className="clh-av-q">{quandoBreve(a.quando)}</span>}
                  </>
                );
                return a.href
                  ? <Link key={a.id} className={`clh-av ${a.gravita}`} href={a.href}>{riga}</Link>
                  : <div key={a.id} className={`clh-av ${a.gravita}`}>{riga}</div>;
              })}
            </div>
          </div>
        )}

        <div className="clh-pannello clh-pannello-lat">
          <div className="clh-p-head">
            <div>
              <span className="clh-p-eti">{t("questa settimana")}</span>
              <b>{generateSettimana} {generateSettimana === 1 ? t("generazione") : t("generazioni")}</b>
            </div>
          </div>
          <div className="clh-sett">
            {settimana.map((g, i) => (
              <span key={i} className={`clh-g ${g.n > 0 ? "pieno" : ""} ${g.oggi ? "oggi" : ""}`}>
                <b>{g.n > 0 ? g.n : ""}</b>
                <em>{g.iniziale}</em>
              </span>
            ))}
          </div>
          <div className="clh-nota-lat">
            <b>{clipSettimana} {clipSettimana === 1 ? t("clip") : t("clip")} · {eur.format(b.speso)} {t("oggi")}</b>
            <p>
              {b.daily_cap > 0
                ? `${t("Restano")} ${eur.format(b.residuo)} ${t("sul tetto di")} ${eur.format(b.daily_cap)}.`
                : t("Tetto a zero: nessuna generazione può partire finché non lo alzi.")}
            </p>
          </div>
        </div>
      </div>

      {/* ── Lo stato degli strumenti: si guarda, non si legge ──────────── */}
      <div className="st-stato">
        <Link className={`st-stato-c ${b.daily_cap > 0 ? "" : "ko"}`} href="/studio/motori">
          <b>{b.daily_cap > 0 ? eur.format(b.residuo) : t("Fermo")}</b>
          <em>{t("Budget di oggi")}</em>
        </Link>
        <Link className={`st-stato-c ${prov.kie ? "" : "ko"}`} href="/studio/motori">
          <b>{prov.kie ? t("KIE attivo") : t("Da collegare")}</b>
          <em>{prov.higgsfield ? t("Higgsfield collegato") : t("Motori")}</em>
        </Link>
        <Link className={`st-stato-c ${conFoto > 0 ? "" : "ko"}`} href="/studio/avatar">
          <b>{avatars.length} {t("avatar")}</b>
          <em>{conFoto > 0 ? `${conFoto} ${t("con foto")}` : t("nessuno con foto")}</em>
        </Link>
        <Link className={`st-stato-c ${chiaviAttive > 0 ? "" : "ko"}`} href="/studio/collegamenti">
          <b>{chiaviAttive} {t("chiavi MCP")}</b>
          <em>{t("per il tuo Claude")}</em>
        </Link>
      </div>

      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>{t("Progetti")}</h3>
            <span className="crt-head-destra">
              <StudioCartelle />
              <StudioNewProject avatars={avatars} angoli={angoliBibbia} cartelle={cartelle.map((c) => ({ id: c.id, name: c.name }))} recenti={recenti} />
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
                            <Link className="st-card" href={`/studio/${p.id}`}>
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
                                {(() => {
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

      {/* ── Le due strade grandi, e le tre stanze ──────────────────────── */}
      <div className="clh-due" style={{ marginTop: 18 }}>
        <Link className="clh-grande" href="/studio/framework">
          <div className="clh-fig clh-fig-fw">
            <span className="clh-fw-col"><i /><i /><i /><i /></span>
            <span className="clh-frecce">→</span>
            <span className="clh-quadro"><i className="clh-q-tit" /><i className="clh-q-sub" /></span>
          </div>
          <div className="clh-grande-t">
            <b>{t("Framework di vendita")}</b>
            <p>{t("31 ad che hanno funzionato, scomposte in sezioni: ogni posizione dice cosa deve ottenere, non «scrivi la scena 4»")}</p>
          </div>
          <span className="clh-prova">{t("Sfogliali")} ›</span>
        </Link>

        <Link className="clh-grande" href="/studio/statiche">
          <div className="clh-fig clh-fig-st">
            <span className="clh-st-g"><i /><i /><i /><i /><i /><i /></span>
          </div>
          <div className="clh-grande-t">
            <b>{t("Statiche in blocco")}</b>
            <p>{t("Riferimenti × lingue × varianti: la struttura si legge una volta, il copy si riscrive per ogni lingua")}</p>
          </div>
          <span className="clh-prova">{t("Provale")} ›</span>
        </Link>
      </div>

      <div className="clh-tre" style={{ marginTop: 12 }}>
        <Link className="clh-media" href="/studio/avatar">
          <div className="clh-fig-m clh-m-av"><i /><i /><i /></div>
          <b>{t("Avatar")}</b>
          <p>{avatars.length} {t("personaggi")} · {conFoto} {t("con foto di riferimento")}</p>
        </Link>
        <Link className="clh-media" href="/studio/motori">
          <div className="clh-fig-m clh-m-mot"><i /><i /></div>
          <b>{t("Motori e budget")}</b>
          <p>{t("Quale modello genera cosa, e il tetto di spesa giornaliero")}</p>
        </Link>
        <Link className="clh-media" href="/studio/collegamenti">
          <div className="clh-fig-m clh-m-mcp"><i /><i /><i /></div>
          <b>{t("Claude via MCP")}</b>
          <p>{t("Il tuo Claude comanda lo Studio: il ragionamento lo paga il tuo abbonamento")}</p>
        </Link>
      </div>

      <section style={{ marginTop: 18, marginBottom: 24 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>{t("Ultime generazioni")}</h3>
            <Link className="tk-btn" href="/studio/libreria">{t("Libreria completa →")}</Link>
          </div>
          {jobs.length === 0 ? (
            <p className="tk-muted">{t("Nessuna generazione finora.")}</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Job</th><th>{t("Tipo")}</th><th>{t("Stato")}</th><th style={{ textAlign: "right" }}>{t("Costo")}</th><th>{t("Quando")}</th></tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td>#{j.id}</td>
                      <td>{j.kind === "video" ? t("Clip") : t("Immagine")}</td>
                      <td className={j.status === "error" ? "tk-bad" : j.status === "done" ? "tk-good" : ""}>
                        {j.status}{j.error ? ` — ${j.error}` : ""}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {eur.format(Number(j.cost_actual ?? j.cost_estimate))}
                        {j.cost_actual == null && <span className="tk-muted"> {t("(stima)")}</span>}
                      </td>
                      <td>{new Date(j.created_at).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
