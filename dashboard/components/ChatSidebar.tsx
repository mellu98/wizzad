"use client";

// Pannello laterale delle chat: cerca, apri, fissa, rinomina, elimina.
// Si apre e si chiude; lo stato resta salvato sul dispositivo.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Conv = { id: number; title: string | null; pinned: boolean; created_at: string; updated_at: string };

const LS_OPEN = "hermes.chats.open.v1";

export default function ChatSidebar({ selectedId }: { selectedId: number | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [items, setItems] = useState<Conv[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [picking, setPicking] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());

  useEffect(() => { setOpen(localStorage.getItem(LS_OPEN) !== "0"); }, []);
  function toggleOpen() {
    setOpen((o) => { localStorage.setItem(LS_OPEN, o ? "0" : "1"); return !o; });
  }

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/hermes/chat/conversations");
      const j = await r.json();
      if (j.ok) setItems(j.conversations as Conv[]);
    } catch { /* offline */ } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function act(payload: Record<string, unknown>, id?: number) {
    if (id) setBusy(id);
    try {
      const r = await fetch("/api/hermes/chat/conversations", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      await load();
      return true;
    } catch { return false; } finally { setBusy(null); setMenu(null); }
  }

  async function remove(c: Conv) {
    if (!confirm(`Eliminare la chat "${c.title ?? `#${c.id}`}"? I messaggi verranno rimossi.`)) return;
    const ok = await act({ id: c.id, action: "delete" }, c.id);
    if (ok && selectedId === c.id) router.push("/hermes?c=new");
  }

  async function removeChecked() {
    if (checked.size === 0) return;
    if (!confirm(`Eliminare ${checked.size} chat? I messaggi verranno rimossi.`)) return;
    const ids = [...checked];
    const ok = await act({ action: "delete", ids });
    if (ok) {
      setChecked(new Set());
      setPicking(false);
      if (selectedId && ids.includes(selectedId)) router.push("/hermes?c=new");
    }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((c) => (c.title ?? "").toLowerCase().includes(needle));
  }, [items, q]);

  const pinned = filtered.filter((c) => c.pinned);
  const rest = filtered.filter((c) => !c.pinned);

  const when = (s: string) => {
    const d = new Date(s);
    const days = Math.floor((Date.now() - d.getTime()) / 86400000);
    if (days === 0) return d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    if (days === 1) return "ieri";
    if (days < 7) return `${days} giorni fa`;
    return d.toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  };

  if (!open) {
    return (
      <button className="cs-reopen" onClick={toggleOpen} title="Mostra le chat">
        ☰ <span>Chat</span>
      </button>
    );
  }

  const row = (c: Conv) => (
    <div className={`cs-item ${selectedId === c.id ? "on" : ""}`} key={c.id}>
      {picking && (
        <input type="checkbox" className="cs-check" checked={checked.has(c.id)}
          onChange={(e) => setChecked((s) => {
            const n = new Set(s);
            if (e.target.checked) n.add(c.id); else n.delete(c.id);
            return n;
          })} />
      )}

      {renaming === c.id ? (
        <input className="cs-rename" autoFocus value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { act({ id: c.id, action: "rename", title: draft }, c.id); setRenaming(null); }
            if (e.key === "Escape") setRenaming(null);
          }}
          onBlur={() => setRenaming(null)} />
      ) : (
        <button className="cs-open" onClick={() => router.push(`/hermes?c=${c.id}`)}>
          <span className="cs-title">{c.pinned && <span className="cs-pin">▸</span>}{c.title ?? `Chat #${c.id}`}</span>
          <span className="cs-when">{when(c.updated_at)}</span>
        </button>
      )}

      {!picking && renaming !== c.id && (
        <div className="cs-menu-wrap">
          <button className="cs-dots" onClick={() => setMenu(menu === c.id ? null : c.id)} disabled={busy === c.id}
            aria-label="Azioni">⋯</button>
          {menu === c.id && (
            <div className="cs-menu">
              <button onClick={() => act({ id: c.id, action: "pin", pinned: !c.pinned }, c.id)}>
                {c.pinned ? "Togli dai fissati" : "Fissa in alto"}
              </button>
              <button onClick={() => { setRenaming(c.id); setDraft(c.title ?? ""); setMenu(null); }}>Rinomina</button>
              <button className="danger" onClick={() => remove(c)}>Elimina</button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <aside className="cs">
      <div className="cs-head">
        <span className="cs-kicker">/ LE TUE CHAT</span>
        <button className="cs-collapse" onClick={toggleOpen} aria-label="Nascondi">⇥</button>
      </div>

      <button className="cs-new" onClick={() => router.push("/hermes?c=new")}>+ Nuova chat</button>

      <div className="cs-tools">
        <input className="cs-search" placeholder="Cerca…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={`cs-pick ${picking ? "on" : ""}`}
          onClick={() => { setPicking((p) => !p); setChecked(new Set()); }}>
          {picking ? "Annulla" : "Seleziona"}
        </button>
      </div>

      {picking && (
        <div className="cs-bulk">
          <span>{checked.size} selezionate</span>
          <button className="cs-bulk-del" disabled={checked.size === 0} onClick={removeChecked}>Elimina</button>
        </div>
      )}

      <div className="cs-list">
        {loading && <div className="cs-empty">Carico…</div>}
        {!loading && filtered.length === 0 && (
          <div className="cs-empty">{q ? "Nessuna chat trovata." : "Nessuna chat ancora."}</div>
        )}
        {pinned.length > 0 && <div className="cs-sec">Fissate</div>}
        {pinned.map(row)}
        {pinned.length > 0 && rest.length > 0 && <div className="cs-sec">Recenti</div>}
        {rest.map(row)}
      </div>

      <div className="cs-foot">{items.length} chat</div>
    </aside>
  );
}
