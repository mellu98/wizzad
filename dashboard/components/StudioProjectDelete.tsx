"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

// Il cestino del progetto. Sta fuori dal Link della card, altrimenti un click
// per eliminare aprirebbe il progetto.
export default function StudioProjectDelete({ id, nome }: { id: number; nome: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function elimina() {
    if (busy) return;
    if (!confirm(`Eliminare l'ad "${nome}"? Se ne vanno scene, frame e generazioni. La spesa già fatta resta nel budget.`)) return;
    setBusy(true);
    const r = await fetch("/api/studio/progetto", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    setBusy(false);
    if (j.ok) router.refresh();
    else alert(`Non eliminato: ${j.error ?? "errore"}`);
  }

  return (
    <button className="st-card-del" type="button" onClick={elimina} disabled={busy} title="Elimina l'ad">
      {busy ? "…" : "🗑"}
    </button>
  );
}
