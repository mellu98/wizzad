"use client";

// Barra superiore globale: brand attivo su cui stai lavorando, crediti token
// del mese, campanella notifiche (cosa richiede la tua approvazione) e account.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Proposal = { id: number; section_path: string; title: string; source_agent: string | null; created_at: string };
type TaskRow = { id: number; title: string; agent: string | null; updated_at: string };
type RunErr = { id: number; agent: string; error: string | null; started_at: string };

type Notif = {
  actionCount: number; totalCount: number; tokensMonth: number;
  proposals: Proposal[]; review: TaskRow[]; blocked: TaskRow[]; errors: RunErr[];
};

const EMPTY: Notif = { actionCount: 0, totalCount: 0, tokensMonth: 0, proposals: [], review: [], blocked: [], errors: [] };

// Il sistema è multi-brand a livello dati (colonna `brand` ovunque): oggi è
// attivo ONYX. Quando arriveranno gli altri brand, questa lista verrà dal DB.
const BRANDS = [{ id: "onyx", name: "ONYX · Anti-russamento", active: true }];

export default function Topbar({ title }: { title?: string }) {
  const [n, setN] = useState<Notif>(EMPTY);
  const [openPanel, setOpenPanel] = useState<null | "notif" | "brand" | "account">(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/hermes/notifications");
        const j = await r.json();
        if (alive && j.ok) setN(j as Notif);
      } catch { /* offline: lascia lo stato precedente */ }
    };
    load();
    const iv = setInterval(load, 30000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  // chiude i pannelli cliccando fuori
  useEffect(() => {
    if (!openPanel) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenPanel(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openPanel]);

  const brand = BRANDS[0];
  const toggle = (p: "notif" | "brand" | "account") => setOpenPanel((cur) => (cur === p ? null : p));

  return (
    <div className="tb" ref={rootRef}>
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
              {BRANDS.map((b) => (
                <div className={`tb-pop-row ${b.active ? "on" : ""}`} key={b.id}>
                  <span className="tb-check">{b.active ? "✓" : ""}</span>
                  <span>{b.name}</span>
                </div>
              ))}
              <div className="tb-pop-sep" />
              <div className="tb-pop-row muted">+ Nuovo brand (presto)</div>
            </div>
          )}
        </div>

        {/* Crediti token del mese */}
        <div className="tb-pill tb-credit" title="Token consumati questo mese da Hermes, agenti e tool">
          <span className="tb-credit-dot" />
          <span className="tb-credit-n">{n.tokensMonth.toLocaleString("it-IT")}</span>
          <span className="tb-credit-lbl">TOKEN</span>
        </div>

        {/* Notifiche */}
        <div className="tb-wrap">
          <button className={`tb-pill tb-bell ${n.actionCount > 0 ? "alert" : ""}`} onClick={() => toggle("notif")}
            aria-label="Notifiche">
            <span>◔</span>
            {n.totalCount > 0 && <span className={`tb-dot ${n.actionCount > 0 ? "act" : ""}`}>{n.totalCount}</span>}
          </button>
          {openPanel === "notif" && (
            <div className="tb-pop wide">
              <div className="tb-pop-head">/ NOTIFICHE</div>

              {n.totalCount === 0 && <div className="tb-empty">Tutto in ordine. Niente in attesa di te.</div>}

              {n.proposals.length > 0 && (
                <>
                  <div className="tb-sec">Da approvare · Bibbia</div>
                  {n.proposals.slice(0, 5).map((p) => (
                    <Link className="tb-item act" key={p.id} href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{p.title}</span>
                      <span className="tb-item-s">{p.section_path}{p.source_agent ? ` · ${p.source_agent}` : ""}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.review.length > 0 && (
                <>
                  <div className="tb-sec">Da rivedere · Task</div>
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
                  <div className="tb-sec">Bloccati</div>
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
                  <div className="tb-sec">Errori recenti</div>
                  {n.errors.slice(0, 3).map((e) => (
                    <Link className="tb-item" key={e.id} href="/hermes/runs" onClick={() => setOpenPanel(null)}>
                      <span className="tb-item-t">{e.agent}</span>
                      <span className="tb-item-s">{(e.error ?? "").slice(0, 70)}</span>
                    </Link>
                  ))}
                </>
              )}

              {n.actionCount > 0 && (
                <Link className="tb-pop-cta" href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                  Apri il centro approvazioni →
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Account */}
        <div className="tb-wrap">
          <button className="tb-avatar" onClick={() => toggle("account")} aria-label="Account">L</button>
          {openPanel === "account" && (
            <div className="tb-acc-pop">
              {/* identità */}
              <div className="tb-acc-id">
                <span className="tb-avatar lg">L</span>
                <span className="tb-acc-id-copy">
                  <strong>@lorenzo</strong>
                  <span>CEO · ONYX</span>
                </span>
              </div>

              {/* switch brand/workspace, in riquadro come il riferimento */}
              <div className="tb-acc-ws">
                <div className="tb-acc-ws-h">Cambia brand</div>
                {BRANDS.map((b) => (
                  <div className="tb-acc-ws-row" key={b.id}>
                    <span className="tb-acc-ws-ic">O</span>
                    <span className="tb-acc-ws-name">{b.name}</span>
                    <span className="tb-acc-ws-tag">Attivo</span>
                  </div>
                ))}
                <div className="tb-acc-ws-row muted">
                  <span className="tb-acc-ws-plus">+</span>
                  <span className="tb-acc-ws-name">Nuovo brand</span>
                  <span className="tb-acc-ws-soon">presto</span>
                </div>
              </div>

              {/* voci */}
              <div className="tb-acc-menu">
                <Link className="tb-acc-row" href="/integrazioni" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">⚙</span> Integrazioni e chiavi
                </Link>
                <Link className="tb-acc-row" href="/hermes/approvazioni" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">✓</span> Approvazioni
                  {n.actionCount > 0 && <span className="tb-acc-badge">{n.actionCount}</span>}
                </Link>
                <Link className="tb-acc-row" href="/hermes/agenti" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">✧</span> Agenti
                </Link>
                <Link className="tb-acc-row" href="/hermes/runs" onClick={() => setOpenPanel(null)}>
                  <span className="tb-acc-ic">▦</span> Consumi ed esecuzioni
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
