import Link from "next/link";
import { notFound } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import AccountAzioni from "@/components/AccountAzioni";
import AdminFondiAccount from "@/components/AdminFondiAccount";
import AdminStudioTrasferisci from "@/components/AdminStudioTrasferisci";
import { leggiAccount, NOME_AZIONE, NOME_PROBLEMA } from "@/lib/superadmin";
import { getServerSupabase } from "@/lib/supabase";
import { moduliDiPiano } from "@/lib/moduli";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  return { title: `${brand} — Superadmin` };
}

// La scheda di un tenant: chi è, cosa fa, quanto costa, cosa non va.
//
// A sinistra si guarda, a destra si agisce. Ogni azione lascia una riga nel
// registro, ed è visibile nella stessa pagina in cui è stata fatta: chi
// gestisce account altrui deve poter rispondere a «cos'è successo qui».

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const quando = (v: string | null) =>
  v ? new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export default async function AccountPage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const { account, membri, registro, problemi, spesa, attivita, errore } = await leggiAccount(brand);

  // I rami: quelli su misura di questo account e quelli del suo piano. La
  // view della plancia non li porta — sono una leva di configurazione, non
  // una metrica, e si leggono dalla tabella.
  const supabase = getServerSupabase();
  const [accRes, pianoRes, adsRes, avRes2, sceneRes, contiRes] = await Promise.all([
    supabase.from("accounts").select("moduli").eq("brand", brand).maybeSingle(),
    account?.plan
      ? supabase.from("billing_plans").select("moduli, tetto_ai").eq("slug", account.plan).maybeSingle()
      : Promise.resolve({ data: null }),
    // Le ads di QUESTO account, con quanto materiale portano dietro: è il
    // numero che dice se una copia costa zero o va rigenerata.
    supabase.from("studio_projects").select("id, name, style, angle, aspect_ratio").eq("brand", brand).order("id", { ascending: false }).limit(60),
    supabase.from("studio_avatars").select("id, name, reference_urls, voice_id").eq("brand", brand).order("id"),
    // `idx` per la copertina (la PRIMA scena col frame) e `avatar_id`/`layout`
    // per sapere quali avatar sono usati: la guardia dello spostamento.
    supabase.from("studio_scenes").select("project_id, idx, start_image_url, video_url, avatar_id, layout").eq("brand", brand).order("idx"),
    // Gli altri account: le destinazioni possibili.
    supabase.from("accounts").select("brand, name").order("name"),
  ]);
  type ScenaAdmin = {
    project_id: number; idx: number; start_image_url: string | null; video_url: string | null;
    avatar_id: number | null;
    layout: { sinistra?: { avatar_id?: number }; destra?: { avatar_id?: number } } | null;
  };
  const scene = ((sceneRes.data as ScenaAdmin[]) ?? []);
  const moduliAccount = ((accRes.data as { moduli: string[] } | null)?.moduli ?? []) as string[];
  const moduliPiano = [...moduliDiPiano(
    String(account?.plan ?? "pro"),
    (pianoRes.data as { moduli: string[] } | null)?.moduli,
  )];

  if (errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore: {errore}</p></div>
      </div>
    );
  }
  if (!account) notFound();

  const speso30 = Number(account.ai_30g ?? 0);
  const canone = Number(account.monthly_price ?? 0);
  const margine = canone - speso30;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">{account.name}</span>
        </div>
      </div>
      <AdminNav problemi={problemi.length} />

      <Testata titolo={account.name} aiuto={<><b>{account.brand} · piano {account.plan}</b>{" — "}{account.status === "active" ? "Attivo" : `Sospeso${account.sospeso_motivo ? `: ${account.sospeso_motivo}` : ""}`} ·
          pagamento {account.pagamento_stato} ·
          {account.attivato_il ? ` cliente dal ${account.attivato_il}` : " data di attivazione non impostata"}
          {account.prova_fino_al ? ` · in prova fino al ${account.prova_fino_al}` : ""}</>} />

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: margine >= 0 ? "var(--good)" : "var(--bad)" }}>
            <div className="head"><span className="label">Margine · 30g</span></div>
            <div className="value">{eur.format(margine)}</div>
            <div className="detail">canone {eur.format(canone)} − AI {eur.format(speso30)}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Speso in AI · sempre</span></div>
            <div className="value">{eur.format(Number(account.ai_totale ?? 0))}</div>
            <div className="detail">tetto {account.tetto_ai === null ? "non impostato" : `${account.tetto_ai} €/settimana`}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Cosa ha fatto</span></div>
            <div className="value">{attivita.job}</div>
            <div className="detail">
              generazioni · {attivita.progetti} progetti · {attivita.task} task · {attivita.run} run
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: problemi.length ? "var(--bad)" : "var(--good)" }}>
            <div className="head"><span className="label">Problemi</span></div>
            <div className="value">{problemi.length}</div>
            <div className="detail">{account.errori_7g} errori negli ultimi 7 giorni</div>
          </div>
        </div>
      </section>

      {/* Le ads e gli avatar: si portano da un account all'altro da qui, dove
          si sta già guardando il cliente. */}
      <AdminStudioTrasferisci
        brand={brand}
        ads={((adsRes.data as { id: number; name: string; style: string | null; angle: string | null; aspect_ratio: string | null }[]) ?? []).map((p) => {
          const sue = scene.filter((s) => s.project_id === p.id);
          return {
            id: p.id, name: p.name, style: p.style, angolo: p.angle,
            formato: p.aspect_ratio ?? "9:16",
            // Le scene arrivano per idx: la prima col frame è la copertina.
            copertina: sue.find((s) => s.start_image_url)?.start_image_url ?? null,
            scene: sue.length,
            frame: sue.filter((s) => s.start_image_url).length,
            clip: sue.filter((s) => s.video_url).length,
          };
        })}
        avatars={((avRes2.data as { id: number; name: string; reference_urls: string[]; voice_id: string | null }[]) ?? [])
          .map((a) => ({
            id: a.id, name: a.name,
            foto: a.reference_urls?.length ?? 0,
            anteprima: a.reference_urls?.[0] ?? null,
            conVoce: !!a.voice_id,
            usato: scene.filter((s) => s.avatar_id === a.id
              || s.layout?.sinistra?.avatar_id === a.id
              || s.layout?.destra?.avatar_id === a.id).length,
          }))}
        conti={((contiRes.data as { brand: string; name: string }[]) ?? [])}
      />

      <div className="adm-due">
        {/* ── colonna sinistra: si guarda ── */}
        <div>
          {problemi.length > 0 && (
            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head"><h3>Cosa non va</h3></div>
              <div className="adm-problemi">
                {problemi.map((p, i) => (
                  <div className={`adm-problema g${p.gravita}`} key={i}>
                    <b>{NOME_PROBLEMA[p.tipo] ?? p.tipo}</b>
                    <p>{p.descrizione}</p>
                    <em>{quando(p.quando)}</em>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-head">
              <h3>Spesa generativa</h3>
              <span className="tk-muted">ultime {spesa.length} righe</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Giorno</th><th>Cosa</th><th>Motore</th><th style={{ textAlign: "right" }}>Costo</th><th>Stato</th></tr>
                </thead>
                <tbody>
                  {spesa.map((s, i) => (
                    <tr key={i}>
                      <td className="tk-muted">{s.day}</td>
                      <td>{s.kind}</td>
                      <td className="tk-muted">{s.provider}</td>
                      <td style={{ textAlign: "right" }}>
                        {eur.format(Number(s.actual ?? s.reserved ?? 0))}
                        {s.actual === null && <span className="tk-muted"> stim.</span>}
                      </td>
                      <td className={s.status === "settled" ? "tk-good" : s.status === "reserved" ? "tk-muted" : "tk-bad"}>
                        {s.status}
                      </td>
                    </tr>
                  ))}
                  {!spesa.length && <tr><td colSpan={5} className="tk-muted">Nessuna spesa registrata.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-head">
              <h3>Registro</h3>
              <span className="tk-muted">cosa è successo su questo account</span>
            </div>
            <div className="adm-registro">
              {registro.map((r) => (
                <div className={`adm-riga-reg ${r.esito}`} key={r.id}>
                  <span className="adm-reg-quando">{quando(r.creato_il)}</span>
                  <span className="adm-reg-chi">{r.attore ?? "sistema"}</span>
                  <span className="adm-reg-cosa">
                    {NOME_AZIONE[r.azione] ?? r.azione}
                    {r.oggetto && <em> · {r.oggetto}</em>}
                  </span>
                  {r.esito !== "ok" && <span className="adm-pill bad">{r.esito}</span>}
                </div>
              ))}
              {!registro.length && (
                <p className="tk-muted">
                  Ancora niente. Il registro si popola da adesso: gli accessi, i cambi di
                  brand e le modifiche fatte da qui.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ── colonna destra: si agisce ── */}
        <div>
          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-head"><h3>Gestione</h3></div>
            <AccountAzioni
              account={{
                brand: account.brand, name: account.name, plan: account.plan, status: account.status,
                monthly_price: account.monthly_price, note: account.note, sospeso_motivo: account.sospeso_motivo,
                prova_fino_al: account.prova_fino_al, attivato_il: account.attivato_il,
                max_brand: account.max_brand, max_utenti: account.max_utenti, tetto_ai: account.tetto_ai,
                fatturazione_email: account.fatturazione_email, piva: account.piva,
                pagamento_metodo: account.pagamento_metodo, pagamento_rif: account.pagamento_rif,
                pagamento_stato: account.pagamento_stato, ultimo_pagamento: account.ultimo_pagamento,
                rinnovo_il: account.rinnovo_il, moduli: moduliAccount,
              }}
              membri={membri.map((m) => ({ id: m.id, email: m.email, role: m.role }))}
              moduliPiano={moduliPiano}
              tettoPiano={(pianoRes.data as { tetto_ai: number | null } | null)?.tetto_ai ?? null}
            />
          </div>

          <AdminFondiAccount
            brand={brand}
            altri={(((contiRes.data as { brand: string; name: string }[] | null) ?? [])).filter((x) => x.brand !== brand)}
          />
        </div>
      </div>
    </div>
  );
}
