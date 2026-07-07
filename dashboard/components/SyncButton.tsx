"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Part = { ok: boolean; skipped?: boolean; detail: string };

export default function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; shopify: Part; meta: Part } | null>(null);

  async function run() {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/sync", { method: "POST" });
      const json = await r.json();
      setRes(json);
      // ricarica i dati server-side (view P&L) con i nuovi record
      router.refresh();
    } catch (e) {
      setRes({
        ok: false,
        shopify: { ok: false, detail: e instanceof Error ? e.message : String(e) },
        meta: { ok: false, detail: "" },
      });
    } finally {
      setBusy(false);
      // il riepilogo sparisce da solo dopo qualche secondo
      setTimeout(() => setRes(null), 6000);
    }
  }

  const line = (label: string, p?: Part) =>
    p ? `${p.ok ? "✓" : "✕"} ${label}: ${p.detail}` : "";

  return (
    <div className="sync-wrap">
      <button className="sync-btn" onClick={run} disabled={busy} title="Aggiorna ordini e spesa">
        <span className={`sync-ico ${busy ? "spin" : ""}`}>⟳</span>
        {busy ? "Sincronizzo…" : "Sincronizza"}
      </button>
      {res && (
        <div className={`sync-pop ${res.ok ? "ok" : "ko"}`} role="status">
          <div>{line("Shopify", res.shopify)}</div>
          <div>{line("Meta", res.meta)}</div>
        </div>
      )}
    </div>
  );
}
