"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

// La cartella del progetto, cambiabile dalla sua pagina: è il gesto con cui
// si organizza l'archivio dopo, senza rifare niente.
export default function StudioProjectFolder({
  progettoId, cartelle, corrente,
}: {
  progettoId: number;
  cartelle: { id: number; name: string }[];
  corrente: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (cartelle.length === 0) return null;

  async function assegna(v: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/studio/cartelle", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "assegna", progetto_id: progettoId, folder_id: v ? Number(v) : null }),
      });
      const j = await leggiJson(r).catch(() => ({ ok: false }));
      if (j.ok) router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <select className="sb-voice" value={corrente ?? ""} disabled={busy}
      onChange={(e) => assegna(e.target.value)} title="In quale cartella vive questo progetto">
      <option value="">🗂 Senza cartella</option>
      {cartelle.map((c) => <option key={c.id} value={c.id}>🗂 {c.name}</option>)}
    </select>
  );
}
