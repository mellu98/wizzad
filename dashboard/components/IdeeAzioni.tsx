"use client";

// I due gesti delle idee in home che hanno bisogno del browser: portare il
// testo di un'ad a Riadatta (passamano: un copy lungo non sta in un URL) e
// copiare una frase.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { lasciaCopione } from "@/lib/passamano";

export function AzioneRiadatta({ testo, origine }: { testo: string; origine: string }) {
  const router = useRouter();
  return (
    <button type="button" className="btn primary" onClick={() => {
      lasciaCopione(testo, "home-idee");
      router.push(`/studio/strumenti/riadatta?origine=${encodeURIComponent(origine)}`);
    }}>Riadattala per il mio prodotto →</button>
  );
}

export function AzioneCopia({ testo }: { testo: string }) {
  const [fatto, setFatto] = useState(false);
  if (!testo) return null;
  return (
    <button type="button" className="btn ghost" onClick={() => {
      void navigator.clipboard.writeText(testo).then(() => { setFatto(true); setTimeout(() => setFatto(false), 1600); }).catch(() => {});
    }}>{fatto ? "Copiata" : "Copia la frase"}</button>
  );
}
