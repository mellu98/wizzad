// Carica un file del browser nello storage dello Studio e ne restituisce
// l'URL pubblico. Tre passi — firma, PUT diretto, URL — perché un video non
// passa da una funzione serverless: il corpo supererebbe il limite prima di
// arrivare.
//
// Era copiato in tre componenti: uno solo, così un errore si corregge in un
// posto.

import { leggiJson } from "@/lib/leggi-json";

export async function caricaFile(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const post = async (body: unknown) => leggiJson(await fetch("/api/studio/upload", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
  try {
    const firma = await post({ azione: "firma", nome: file.name });
    if (!firma.ok) return { ok: false, error: firma.error ?? "caricamento non riuscito" };
    const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
    if (!su.ok) return { ok: false, error: su.status === 413 ? "il file è troppo grande per lo storage" : `storage HTTP ${su.status}` };
    const pub = await post({ azione: "url_pubblico", path: firma.path });
    if (!pub.ok) return { ok: false, error: pub.error ?? "URL non disponibile" };
    return { ok: true, url: pub.url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "rete non raggiungibile" };
  }
}
