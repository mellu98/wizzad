import Link from "next/link";
import StudioNewProject from "@/components/StudioNewProject";
import StudioCartelle, { CartellaAzioni } from "@/components/StudioCartelle";
import StudioProjectDelete from "@/components/StudioProjectDelete";
import { stileById } from "@/lib/studio/styles";
import { getServerSupabase } from "@/lib/supabase";
import { statoProvider } from "@/lib/studio/providers";
import { diagnosiStudio } from "@/lib/studio/diagnosi";
import { brandAttivo } from "@/lib/brand";
import { tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Budget = { daily_cap: number; residuo: number; speso: number };
type Progetto = { id: number; name: string; angle: string | null; status: string; created_at: string; style: string | null; folder_id: number | null };
type Cartella = { id: number; name: string; bibbia_mode: string };
type Avatar = { id: number; name: string };
type Job = { id: number; kind: string; status: string; error: string | null; cost_actual: number | null; cost_estimate: number; created_at: string };

// La prima schermata dello Studio: le ads in lavorazione. Budget, avatar e
// collegamenti hanno la loro pagina — stavano tutti impilati qui e per
// arrivare ai progetti si scorreva mezzo schermo di impostazioni.
export default async function StudioPage() {
  const t = await tradutt();
  const supabase = getServerSupabase();
  const [budRes, progRes, cartRes, avRes, jobRes, keyRes, prov, angRes, diag] = await Promise.all([
    supabase.from("v_ai_budget_today").select("daily_cap, residuo, speso").eq("brand", (await brandAttivo())).maybeSingle(),
    supabase.from("studio_projects").select("id, name, angle, status, created_at, style, folder_id").eq("brand", (await brandAttivo())).order("id", { ascending: false }).limit(48),
    supabase.from("studio_folders").select("id, name, bibbia_mode").eq("brand", (await brandAttivo())).order("created_at"),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", (await brandAttivo())).order("id"),
    supabase.from("studio_jobs").select("id, kind, status, error, cost_actual, cost_estimate, created_at").eq("brand", (await brandAttivo())).order("id", { ascending: false }).limit(10),
    supabase.from("mcp_keys").select("id, revoked").eq("brand", (await brandAttivo())),
    statoProvider(),
    supabase.from("bibbia_sections").select("content").eq("brand", (await brandAttivo())).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle(),
    diagnosiStudio(),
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
  const avatarRows = (avRes.data as { id: number; name: string; reference_urls: string[] }[]) ?? [];
  const avatars: Avatar[] = avatarRows.map((a) => ({ id: a.id, name: a.name }));
  const conFoto = avatarRows.filter((a) => (a.reference_urls?.length ?? 0) > 0).length;
  const jobs = (jobRes.data as Job[]) ?? [];
  const chiaviAttive = ((keyRes.data as { revoked: boolean }[]) ?? []).filter((k) => !k.revoked).length;

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t("Dall'angolo alla clip montata, senza uscire da qui")}</div>
        <h1 className="hm-titolo">{t("Le tue ads")}</h1>
        <p className="hm-sub">
          {t("Ogni ad è un progetto: si sceglie il flow di vendita, si scrive il copy nella Lavagna, si generano i frame e le clip, si fa una voce unica per tutta l'ad e si esce con un progetto di montaggio pronto.")}
        </p>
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

      <section>
        <div className="kpis">
          <Link className="kpi kpi-link" href="/studio/motori"
            style={{ ["--kpi-accent" as string]: b.daily_cap > 0 ? "var(--series-1)" : "var(--series-3)" }}>
            <div className="head"><span className="label">{t("Budget AI di oggi")}</span></div>
            <div className="value">{b.daily_cap > 0 ? eur.format(b.residuo) : t("Fermo")}</div>
            <div className="detail">
              {b.daily_cap > 0
                ? `${t("residuo su")} ${eur.format(b.daily_cap)} · ${t("speso")} ${eur.format(b.speso)}`
                : t("tetto a zero: nessuna generazione può partire")}
            </div>
          </Link>
          <Link className="kpi kpi-link" href="/studio/motori"
            style={{ ["--kpi-accent" as string]: prov.kie ? "var(--series-2)" : "var(--series-3)" }}>
            <div className="head"><span className="label">{t("Provider")}</span></div>
            <div className="value">{prov.kie ? t("KIE attivo") : t("Da collegare")}</div>
            <div className="detail">{prov.higgsfield ? t("Higgsfield collegato") : t("Higgsfield non configurato")}</div>
          </Link>
          <Link className="kpi kpi-link" href="/studio/avatar"
            style={{ ["--kpi-accent" as string]: conFoto > 0 ? "var(--series-4)" : "var(--series-3)" }}>
            <div className="head"><span className="label">{t("Avatar")}</span></div>
            <div className="value">{avatars.length}</div>
            <div className="detail">
              {conFoto > 0 ? `${conFoto} ${t("con foto di riferimento")}` : t("nessuno con foto: il volto cambierà a ogni clip")}
            </div>
          </Link>
          <Link className="kpi kpi-link" href="/studio/collegamenti"
            style={{ ["--kpi-accent" as string]: chiaviAttive > 0 ? "var(--series-2)" : "var(--series-3)" }}>
            <div className="head"><span className="label">{t("Accesso MCP")}</span></div>
            <div className="value">{chiaviAttive}</div>
            <div className="detail">{t("chiavi attive per il tuo Claude")}</div>
          </Link>
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h3>{t("Progetti")}</h3>
            <span className="crt-head-destra">
              <StudioCartelle />
              <StudioNewProject avatars={avatars} angoli={angoliBibbia} cartelle={cartelle.map((c) => ({ id: c.id, name: c.name }))} />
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
                              <div className="st-card-top">
                                <span className="st-card-ic">{st.icon}</span>
                                <span className={`st-card-status st-${p.status}`}>{p.status}</span>
                              </div>
                              <b>{p.name}</b>
                              <em>{p.angle ?? st.nome}</em>
                              <span className="st-card-stile">{st.nome}</span>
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
