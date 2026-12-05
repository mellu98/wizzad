"use client";

// Barra superiore globale: brand attivo su cui stai lavorando, crediti token
// del mese, campanella notifiche (cosa richiede la tua approvazione) e account.

import Link from "next/link";
import { useT } from "@/components/LinguaProvider";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { sulSito } from "@/lib/sito/rotte";
import { leggiJson } from "@/lib/leggi-json";
import { altroTema, cookieTema, temaDa, type Tema } from "@/lib/tema";

type Proposal = { id: number; section_path: string; title: string; source_agent: string | null; created_at: string };
type TaskRow = { id: number; title: string; agent: string | null; updated_at: string };
type RunErr = { id: number; agent: string; error: string | null; started_at: string };

type BloccoStudio = { titolo: string; motivo: string; azione: string; gravita: string; href: string | null };
type Notif = {
  actionCount: number; totalCount: number; tokensMonth: number;
  /** false a perimetro chiuso: niente token, task né link a Hermes */
  hermes?: boolean;
  proposals: Proposal[]; review: TaskRow[]; blocked: TaskRow[]; errors: RunErr[];
  studio?: BloccoStudio[];
};

const EMPTY: Notif = { actionCount: 0, totalCount: 0, tokensMonth: 0, proposals: [], review: [], blocked: [], errors: [], studio: [] };

// Il sistema è multi-brand a livello dati (colonna `brand` ovunque): la lista
// viene dal DB (accounts) e il brand attivo vive in un cookie di sessione.
type Account = { brand: string; name: string; plan: string };
const FALLBACK: Account = { brand: "onyx", name: "Il tuo brand", plan: "pro" };

type Toast = {
  key: string; kind: "approve" | "done" | "error";
  title: string; body: string; proposalId?: number; href?: string;
};

export default function Topbar({ title }: { title?: string }) {
  const pathname = usePathname();
  // `tr`, non `t`: in questo file `t` è gia' il singolo toast, e sovrascriverlo
  // sarebbe un bug silenzioso dentro il map.
  const tr = useT();
  const [n, setN] = useState<Notif>(EMPTY);
  const [openPanel, setOpenPanel] = useState<null | "notif" | "brand" | "account">(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([FALLBACK]);
  const [attivo, setAttivo] = useState("onyx");
  const [switching, setSwitching] = useState(false);
  // Chi sei davvero: arriva dalla sessione, non da una stringa scritta a mano.
  const [io, setIo] = useState<{ email: string; ruolo: string } | null>(null);
  // «Nuovo brand» dallo switcher: form inline, prezzo dichiarato PRIMA.
  const [nuovoBrand, setNuovoBrand] = useState(false);
  // Il filtro dei brand: con due si clicca, con dieci si cerca. Compare da
  // sette in su, e la lista scorre nel suo riquadro — Impostazioni e Esci
  // restano sempre raggiungibili sotto.
  const [filtroBrand, setFiltroBrand] = useState("");
  // Il tema mostrato sul bottone: si legge dall'<html> appena la pagina c'è.
  const [temaUi, setTemaUi] = useState<Tema>("chiaro");
  useEffect(() => { setTemaUi(temaDa(document.documentElement.dataset.tema)); }, []);
  const [nomeNuovo, setNomeNuovo] = useState("");
  const [creando, setCreando] = useState(false);
  const [erroreNuovo, setErroreNuovo] = useState<string | null>(null);
  const [contoNuovo, setContoNuovo] = useState<{ puo: boolean; costo_prossima: number } | null>(null);

  // Sulla vetrina la topbar non si disegna, ma gli effetti partivano lo
  // stesso: la home pubblica chiamava le API dell'app ogni trenta secondi e
  // le vedevi fallire nella console del visitatore. Il controllo va qui
  // dentro, non solo davanti al return.
  // wizzad.ai ha la sua barra in alto (artefatto, componente «barra in alto»):
  // la globale lì non si disegna, come sulla vetrina.
  const inVetrina = sulSito(pathname) || pathname === "/wizzad" || (pathname ?? "").startsWith("/wizzad/");

  useEffect(() => {
    if (inVetrina) return;
    let vivo = true;
    fetch("/api/brand").then((r) => r.json()).then((j) => {
      if (vivo && j.ok && Array.isArray(j.accounts) && j.accounts.length) {
        setAccounts(j.accounts); setAttivo(j.attivo);
      }
    }).catch(() => {});
    fetch("/api/io").then((r) => r.json())
      .then((j) => { if (vivo && j.ok && j.utente) setIo(j.utente); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [inVetrina]);
  const rootRef = useRef<HTMLDivElement>(null);
  // id già annunciati: evita di ri-mostrare lo stesso toast a ogni polling
  const announced = useRef<Set<string>>(new Set());
  const first = useRef(true);

  const drop = (key: string) => setToasts((t) => t.filter((x) => x.key !== key));

  useEffect(() => {
    if (inVetrina) return;
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/hermes/notifications");
        const j = await r.json();
        if (!alive || !j.ok) return;
        const next = j as Notif;
        setN(next);

        // Alla prima lettura registro senza annunciare (altrimenti pioverebbero
        // toast per lavoro già visto); dai giri successivi annuncio le novità.
        const fresh: Toast[] = [];
        for (const p of next.proposals) {
          const key = `prop-${p.id}`;
          if (announced.current.has(key)) continue;
          announced.current.add(key);
          if (!first.current) {
            fresh.push({
              key, kind: "approve", proposalId: p.id,
              title: tr("Un agente ha finito un lavoro"),
              body: `${p.title} — ${tr("vuole scrivere in")} ${p.section_path}.`,
              href: "/hermes/approvazioni",
            });
          }
        }
        for (const t of next.review) {
          const key = `rev-${t.id}`;
          if (announced.current.has(key)) continue;
          announced.current.add(key);
          if (!first.current) {
            fresh.push({
              key, kind: "done", title: tr("Task pronto da rivedere"),
              body: `#${t.id} · ${t.title}`, href: "/hermes/tasks",
            });
          }
        }
        for (const e of next.errors) {
          const key = `err-${e.id}`;
          if (announced.current.has(key)) continue;
          announced.current.add(key);
          if (!first.current) {
            fresh.push({
              key, kind: "error", title: `${e.agent} ${tr("si è fermato")}`,
              body: (e.error ?? tr("Errore non registrato")).slice(0, 130), href: "/hermes/runs",
            });
          }
        }
        first.current = false;
        if (fresh.length) setToasts((cur) => [...fresh, ...cur].slice(0, 4));
      } catch { /* offline: lascia lo stato precedente */ }
    };
    load();
    const iv = setInterval(load, 30000);
    return () => { alive = false; clearInterval(iv); };
  }, [inVetrina]);

  // Approva/scarta direttamente dalla notifica: il lavoro viene applicato davvero.
  async function decide(id: number, action: "approve" | "reject", toastKey?: string) {
    setBusyId(id);
    try {
      const r = await fetch("/api/hermes/proposals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const j = await leggiJson(r);
      if (!j.ok) {
        // Un sì che non si è applicato va detto: la proposta resta in attesa.
        setToasts((cur) => [{ key: `ko-${id}-${Date.now()}`, kind: "error" as const, title: tr("Non applicata"), body: String(j.error ?? "") }, ...cur].slice(0, 4));
        return;
      }
      if (j.ok) {
        setN((cur) => ({
          ...cur,
          proposals: cur.proposals.filter((p) => p.id !== id),
          actionCount: Math.max(0, cur.actionCount - 1),
          totalCount: Math.max(0, cur.totalCount - 1),
        }));
        if (toastKey) drop(toastKey);
        const confirmToast: Toast = {
          key: `ok-${id}-${action}`, kind: "done",
          title: action === "approve" ? tr("Approvato e scritto") : tr("Proposta scartata"),
          body: action === "approve" ? tr("Il contenuto è stato scritto nella Bibbia.") : tr("Nessuna modifica applicata."),
        };
        setToasts((cur) => [confirmToast, ...cur].slice(0, 4));
      }
    } finally { setBusyId(null); }
  }

  // chiude i pannelli cliccando fuori
  useEffect(() => {
    if (!openPanel) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenPanel(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openPanel]);

  const brand = accounts.find((a) => a.brand === attivo) ?? FALLBACK;
  const toggle = (p: "notif" | "brand" | "account") => setOpenPanel((cur) => (cur === p ? null : p));

  // Il costo della prossima posizione, chiesto quando si apre il pannello
  // account: il bottone «Nuovo brand» deve dire subito se e quanto costa.
  useEffect(() => {
    if (openPanel !== "account" || contoNuovo || inVetrina) return;
    let vivo = true;
    fetch("/api/account").then((r) => r.json())
      .then((j) => { if (vivo && j.ok) setContoNuovo({ puo: !!j.puo, costo_prossima: Number(j.costo_prossima ?? 0) }); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [openPanel, contoNuovo, inVetrina]);

  async function creaBrand() {
    const nome = nomeNuovo.trim();
    if (!nome || creando) return;
    setCreando(true); setErroreNuovo(null);
    try {
      const r = await fetch("/api/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "posizione_aggiungi", nome }),
      });
      const j = await r.json();
      if (!j.ok) { setErroreNuovo(j.error ?? "Brand non creato"); return; }
      // Il biglietto è già rifirmato dalla risposta: si entra direttamente
      // nel brand nuovo, con la home del suo piano.
      await cambiaBrand(j.brand);
    } catch (e) { setErroreNuovo((e as Error).message); }
    finally { setCreando(false); }
  }

  // Cambiare brand è cambiare tenant: cookie e ricarica piena, così ogni
  // pagina server rilegge i SUOI dati e niente resta del brand precedente.
  async function cambiaBrand(b: string) {
    if (switching) return;
    setSwitching(true);
    try {
      const r = await fetch("/api/brand", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brand: b }),
      });
      const j = await r.json().catch(() => ({ ok: false }));
      if (j.ok) {
        // Cliccare un brand porta DENTRO quel brand: la sua casa operativa,
        // vista come la vede quel profilo — non la stessa pagina col cookie
        // cambiato. Chi sta in plancia e sceglie un tenant vuole vederlo, non
        // amministrarlo da fuori. La casa dipende dal piano: chi ha solo lo
        // Studio atterra sullo Studio, gli altri sulla panoramica.
        const piano = String(j.piano ?? "pro");
        window.location.href = j.perimetro === "studio" || piano === "ads_ai" || piano === "dev" ? "/studio" : "/panoramica";
      } else setSwitching(false);
    } catch { setSwitching(false); }
  }

  // La vetrina ha la sua nav: la topbar dell'app sopra il sito pubblico è
  // un'interfaccia che parla a due persone diverse nello stesso pixel.
  if (inVetrina) return null;

  return (
    <>
    {/* Velo scuro quando un pannello e aperto: la topbar resta sopra e le
        notifiche risaltano invece di confondersi col contenuto sotto. */}
    {openPanel && <div className="tb-scrim" onClick={() => setOpenPanel(null)} />}

    {/* Toast: compaiono da soli quando un agente consegna un lavoro */}
    {toasts.length > 0 && (
      <div className="tst-wrap">
        {toasts.map((t) => (
          <div className={`tst ${t.kind}`} key={t.key}>
            <button className="tst-x" onClick={() => drop(t.key)} aria-label={tr("Chiudi")}>×</button>
            <span className={`tst-ic ${t.kind}`}>{t.kind === "error" ? "✕" : t.kind === "approve" ? "◔" : "✓"}</span>
            <div className="tst-copy">
              <strong>{t.title}</strong>
              <p>{t.body}</p>
              <div className="tst-act">
                {t.proposalId && (
                  <button className="tst-btn primary" disabled={busyId === t.proposalId}
                    onClick={() => decide(t.proposalId as number, "approve", t.key)}>
                    {busyId === t.proposalId ? tr("Applico…") : tr("Accetta")}
                  </button>
                )}
                {t.href && (
                  <Link className="tst-btn" href={t.href} onClick={() => drop(t.key)}>
                    {t.proposalId ? tr("Guarda") : tr("Apri")}
                  </Link>
                )}
                {!t.href && !t.proposalId && (
                  <button className="tst-btn" onClick={() => drop(t.key)}>Ok</button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    )}

    <div className="tb tb-fixed" ref={rootRef}>
      {title && <div className="tb-title">{title}</div>}

      <div className="tb-right">
        {/* Brand / workspace attivo */}
        <div className="tb-wrap">
          <button className="tb-pill tb-brand" onClick={() => toggle("brand")}>
            <span className="tb-brand-ic">▣</span>
            <span className="tb-brand-name">{brand.name}</span>
            <span className="tb-caret">{openPanel === "brand" ? "⌃" : "⌄"}</span>
          </button>
          {openPanel === "brand" && (
            <div className="tb-pop">
              <div className="tb-pop-head">/ BRAND ATTIVO</div>
              {accounts.map((b) => (
                <button type="button" className={`tb-pop-row tb-pop-btn ${b.brand === attivo ? "on" : ""}`} key={b.brand}
                  disabled={switching} onClick={() => cambiaBrand(b.brand)}>
                  <span className="tb-check">{b.brand === attivo ? "✓" : ""}</span>
                  <span>{switching && b.brand !== attivo ? "…" : b.name}</span>
                  <span className="tb-pop-piano">{b.plan === "ads_ai" ? "solo ads AI" : b.plan}</span>
                </button>
              ))}
              <div className="tb-pop-sep" />
              <div className="tb-pop-row muted">+ Nuovo brand (presto)</div>
            </div>
          )}
        </div>

        {/* Crediti token del mese: sono di Hermes e degli agenti, quindi a
            perimetro chiuso non si mostrano. */}
        {n.hermes === true && <div className="tb-pill tb-credit" title="Token consumati questo mese da Hermes, agenti e tool">
          <span className="tb-credit-dot" />
          <span className="tb-credit-n">{n.tokensMonth.toLocaleString("it-IT", { useGrouping: true })}</span>
          <span className="tb-credit-lbl">TOKEN</span>
        </div>}

        {/* Notifiche */}
        <div className="tb-wrap">
          <button className={`tb-pill tb-bell ${n.actionCount > 0 ? "alert" : ""}`} onClick={() => toggle("notif")}
            aria-label={tr("Notifiche")}>
            <span>◔</span>
            {n.totalCount > 0 && <span className={`tb-dot ${n.actionCount > 0 ? "act" : ""}`}>{n.totalCount}</span>}
          </button>
          {openPanel === "notif" && (
            <div className="tb-pop wide">
              <div className="tb-pop-head">{tr("/ NOTIFICHE")}</div>

              {n.totalCount === 0 && <div className="tb-empty">{tr("Tutto in ordine. Niente in attesa di te.")}</div>}

              {(n.studio ?? []).length > 0 && (
                <>
                  <div className="tb-sec">{tr("Studio · cosa manca")}</div>
                  {(n.studio ?? []).slice(0, 5).map((b) => (
                    <Link className="tb-item" key={b.titolo} href={b.href ?? "/studio/motori"} onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{b.gravita === "ferma" ? "✕ " : "! "}{b.titolo}</span>
                      <span className="tb-item-s">{b.azione}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.proposals.length > 0 && (
                <>
                  <div className="tb-sec">{tr("Da approvare · Bibbia")}</div>
                  {n.proposals.slice(0, 6).map((p) => (
                    <div className="tb-work" key={p.id}>
                      <button className="tb-work-head" onClick={() => setExpanded(expanded === p.id ? null : p.id)}>
                        <span className="tb-work-plus">{expanded === p.id ? "−" : "+"}</span>
                        <span className="tb-work-copy">
                          <span className="tb-item-t">{p.title}</span>
                          <span className="tb-item-s">{p.section_path}{p.source_agent ? ` · ${p.source_agent}` : ""}</span>
                        </span>
                      </button>
                      {expanded === p.id && (
                        <div className="tb-work-body">
                          {n.hermes === true && (
                            <Link className="tb-work-open" href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                              {tr("Apri per leggere tutto il contenuto →")}
                            </Link>
                          )}
                        </div>
                      )}
                      <div className="tb-work-act">
                        <button className="tb-ok" disabled={busyId === p.id} onClick={() => decide(p.id, "approve")}>
                          {busyId === p.id ? "…" : `✓ ${tr("Accetta")}`}
                        </button>
                        <button className="tb-no" disabled={busyId === p.id} onClick={() => decide(p.id, "reject")}>{tr("Scarta")}</button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {n.review.length > 0 && (
                <>
                  <div className="tb-sec">{tr("Da rivedere · Task")}</div>
                  {n.review.slice(0, 5).map((t) => (
                    <Link className="tb-item act" key={t.id} href="/hermes/tasks" onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{t.title}</span>
                      <span className="tb-item-s">#{t.id}{t.agent ? ` · ${t.agent}` : ""}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.blocked.length > 0 && (
                <>
                  <div className="tb-sec">{tr("Bloccati")}</div>
                  {n.blocked.slice(0, 4).map((t) => (
                    <Link className="tb-item" key={t.id} href="/hermes/tasks" onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{t.title}</span>
                      <span className="tb-item-s">#{t.id}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.errors.length > 0 && (
                <>
                  <div className="tb-sec">{tr("Errori recenti")}</div>
                  {n.errors.slice(0, 3).map((e) => (
                    <Link className="tb-item" key={e.id} href="/hermes/runs" onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{e.agent}</span>
                      <span className="tb-item-s">{(e.error ?? "").slice(0, 70)}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.actionCount > 0 && n.hermes === true && (
                <Link className="tb-pop-cta" href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                  {tr("Apri il centro approvazioni →")}
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Account */}
        <div className="tb-wrap">
          <button className="tb-avatar" onClick={() => toggle("account")} aria-label={tr("Account")}>
            {(io?.email ?? "?").charAt(0).toUpperCase()}
          </button>
          {openPanel === "account" && (
            <div className="tb-acc-pop">
              {/* identità */}
              <div className="tb-acc-id">
                <span className="tb-avatar lg">{(io?.email ?? "?").charAt(0).toUpperCase()}</span>
                <span className="tb-acc-id-copy">
                  <strong>{io ? io.email.split("@")[0] : tr("ospite")}</strong>
                  <span>{io ? `${io.ruolo} · ${brand.name}` : tr("sessione assente")}</span>
                </span>
              </div>

              {/* switch brand/workspace, in riquadro come il riferimento */}
              <div className="tb-acc-ws">
                <div className="tb-acc-ws-h">{tr("Cambia brand")}</div>
                {io?.ruolo === "superadmin" && (
                  <Link className="tb-acc-ws-row tb-acc-ws-admin" href="/admin" onClick={() => setOpenPanel(null)}>
                    <span className="tb-acc-ws-ic">◇</span>
                    <span className="tb-acc-ws-name">{tr("Plancia")}</span>
                    <span className="tb-acc-ws-tag">{tr("tutta la piattaforma")}</span>
                  </Link>
                )}
                {accounts.length > 6 && (
                  <input className="tb-acc-cerca" value={filtroBrand} placeholder={tr("Cerca un brand…")}
                    onChange={(e) => setFiltroBrand(e.target.value)} />
                )}
                <div className="tb-acc-ws-lista">
                  {accounts
                    .filter((b) => !filtroBrand.trim()
                      || b.name.toLowerCase().includes(filtroBrand.trim().toLowerCase())
                      || b.brand.toLowerCase().includes(filtroBrand.trim().toLowerCase()))
                    // il brand attivo in testa: è quello che cerchi per capire dove sei
                    .sort((x, y) => Number(y.brand === attivo) - Number(x.brand === attivo) || x.name.localeCompare(y.name))
                    .map((b) => (
                    <button type="button" className="tb-acc-ws-row tb-pop-btn" key={b.brand}
                      disabled={switching} onClick={() => cambiaBrand(b.brand)}>
                      <span className="tb-acc-ws-ic">{b.name.charAt(0)}</span>
                      <span className="tb-acc-ws-name">{b.name}</span>
                      {b.brand === attivo && <span className="tb-acc-ws-tag">{tr("Attivo")}</span>}
                    </button>
                  ))}
                </div>
                {/* Un brand in più, da qui: il prezzo sta sul bottone. I membri
                    non lo vedono — non possono far crescere la fattura altrui. */}
                {(contoNuovo?.puo ?? false) && (
                  <>
                    <button type="button" className="tb-acc-ws-row tb-pop-btn"
                      onClick={() => { setNuovoBrand((v) => !v); setErroreNuovo(null); }}>
                      <span className="tb-acc-ws-plus">+</span>
                      <span className="tb-acc-ws-name">{tr("Nuovo brand")}</span>
                      <span className="tb-acc-ws-tag">
                        {contoNuovo!.costo_prossima > 0
                          ? `+${contoNuovo!.costo_prossima.toFixed(2).replace(".", ",")} €/${tr("mese")}`
                          : tr("incluso")}
                      </span>
                    </button>
                    {nuovoBrand && (
                      <div className="tb-nuovo">
                        <input autoFocus value={nomeNuovo} onChange={(e) => setNomeNuovo(e.target.value)}
                          placeholder={tr("Il nome del brand (es. Aurora Skincare)")}
                          onKeyDown={(e) => { if (e.key === "Enter") void creaBrand(); if (e.key === "Escape") setNuovoBrand(false); }} />
                        <button type="button" className="tb-nuovo-go" disabled={creando || !nomeNuovo.trim()}
                          onClick={() => void creaBrand()}>
                          {creando ? "…" : tr("Crea")}
                        </button>
                        <p className="tb-nuovo-nota">
                          {tr("Ordini, creative, Bibbia e chiavi separati dagli altri brand.")}{" "}
                          {contoNuovo!.costo_prossima > 0
                            ? tr("Il costo entra dal prossimo rinnovo.")
                            : tr("È compreso nel tuo piano: il canone non cambia.")}
                        </p>
                        {erroreNuovo && <p className="tb-nuovo-errore">{erroreNuovo}</p>}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* voci */}
              <div className="tb-acc-menu">
                <Link className="tb-acc-row" href="/impostazioni" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">⚙</span> {tr("Impostazioni")}
                </Link>
                <Link className="tb-acc-row" href="/integrazioni" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">⇄</span> {tr("Integrazioni e chiavi")}
                </Link>
                {n.hermes === true && (
                  <>
                    <Link className="tb-acc-row" href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                      <span className="tb-acc-ic">✓</span> {tr("Approvazioni")}
                      {n.actionCount > 0 && <span className="tb-acc-badge">{n.actionCount}</span>}
                    </Link>
                    <Link className="tb-acc-row" href="/hermes/agenti" onClick={() => setOpenPanel(null)}>
                      <span className="tb-acc-ic">✧</span> {tr("Agenti")}
                    </Link>
                    <Link className="tb-acc-row" href="/hermes/runs" onClick={() => setOpenPanel(null)}>
                      <span className="tb-acc-ic">▦</span> {tr("Consumi ed esecuzioni")}
                    </Link>
                  </>
                )}
                {/* Il tema si cambia qui e vale subito: l'attributo sull'<html>
                    per questa pagina, il cookie per le prossime (le legge il
                    server, così non c'è il lampo del colore sbagliato). */}
                <button type="button" className="tb-acc-row tb-tema" onClick={() => {
                  const ora = temaDa(document.documentElement.dataset.tema) as Tema;
                  const nuovo = altroTema(ora);
                  document.documentElement.dataset.tema = nuovo;
                  document.cookie = cookieTema(nuovo);
                  setTemaUi(nuovo);
                }}>
                  <span className="tb-acc-ic">{temaUi === "scuro" ? "☀" : "☾"}</span>
                  {temaUi === "scuro" ? tr("Passa al tema chiaro") : tr("Passa al tema scuro")}
                </button>
                {io ? (
                  <button type="button" className="tb-acc-row tb-pop-btn" onClick={async () => {
                    await fetch("/api/auth", { method: "DELETE" });
                    window.location.href = "/";
                  }}>
                    <span className="tb-acc-ic">⏻</span> {tr("Esci")}
                  </button>
                ) : (
                  <Link className="tb-acc-row" href="/accedi" onClick={() => setOpenPanel(null)}>
                    <span className="tb-acc-ic">⏻</span> {tr("Accedi")}
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
