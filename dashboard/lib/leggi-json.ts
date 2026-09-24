// La risposta di una rotta, letta senza mai esplodere.
//
// `response.json()` lancia quando il corpo non è JSON — ed è esattamente il
// caso in cui serve sapere cosa è successo: Vercel che taglia una funzione
// dopo il suo tempo massimo risponde con una pagina di testo, un file troppo
// grande con un 413, un errore di piattaforma con HTML. L'eccezione finiva
// nel `finally` del bottone: lo spinner si spegneva, nessun messaggio
// compariva, e «il bottone non fa niente» è la frase con cui si descrive un
// errore che non è stato mostrato.
//
// Qui ogni risposta diventa un oggetto con `ok` ed `error`, la stessa forma
// che le rotte dello Studio restituiscono già — così il ramo d'errore che i
// componenti hanno scritto funziona anche quando a rispondere non è la rotta.
//
// Usabile nel browser e sul server: nessuna dipendenza.

export function motivoNonJson(status: number, testo: string): string {
  if (status === 504 || /FUNCTION_INVOCATION_TIMEOUT|timed? ?out/i.test(testo)) {
    return "il server ci ha messo troppo e la richiesta è stata interrotta (timeout). Se era una generazione lunga, ricarica: potrebbe essere partita lo stesso";
  }
  if (status === 413 || /PAYLOAD_TOO_LARGE|too large/i.test(testo)) return "il file o il testo è troppo grande per essere inviato";
  if (status === 401 || status === 403) return "sessione scaduta o accesso negato: ricarica la pagina";
  if (status === 404) return "la funzione non è stata trovata (pagina da ricaricare dopo un aggiornamento?)";
  if (status >= 500) return `errore del server (HTTP ${status})`;
  return `risposta non leggibile (HTTP ${status})`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function leggiJson(r: Response): Promise<any> {
  let testo = "";
  try { testo = await r.text(); } catch { /* corpo non leggibile: resta vuoto */ }
  if (!testo.trim()) {
    return r.ok ? { ok: true } : { ok: false, error: `Il server non ha risposto: ${motivoNonJson(r.status, "")}.` };
  }
  try {
    return JSON.parse(testo);
  } catch {
    return { ok: false, error: `Il server non ha risposto: ${motivoNonJson(r.status, testo.slice(0, 500))}.` };
  }
}
