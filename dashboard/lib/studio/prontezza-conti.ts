// Cosa serve collegato perché una cosa si possa fare, detto PRIMA di premere.
//
// File PURO — prove in `scripts/prova-casistiche.ts`. Lo stato vero lo legge
// `prontezza.ts` (server); qui c'è solo la traduzione di «manca X» in una
// frase con un posto dove sistemarlo.
//
// La regola è quella di `cosaManca()` delle ricette, allargata a tutto lo
// Studio: un errore che si scopre dopo aver compilato un modulo è lo stesso
// errore detto nel momento peggiore.

export type Collegamento = "kie" | "claude" | "elevenlabs" | "heygen" | "avatar" | "adlibrary";

export type StatoCollegamenti = Record<Collegamento, boolean>;

export const COLLEGAMENTI: Record<Collegamento, { nome: string; cosaFa: string; href: string; azione: string }> = {
  kie: {
    nome: "Motore immagini e video", cosaFa: "genera i frame e le clip",
    href: "/integrazioni", azione: "Collega KIE (o attiva i crediti wizzadd.ai)",
  },
  claude: {
    nome: "Claude", cosaFa: "scrive e riscrive i testi",
    href: "/integrazioni", azione: "Collega Claude",
  },
  elevenlabs: {
    nome: "ElevenLabs", cosaFa: "voci, trascrizioni e audio",
    href: "/integrazioni", azione: "Collega ElevenLabs",
  },
  heygen: {
    nome: "HeyGen", cosaFa: "il presentatore che legge minuti di copione",
    href: "/integrazioni", azione: "Collega HeyGen",
  },
  avatar: {
    nome: "Un volto", cosaFa: "la persona che recita, sempre la stessa",
    href: "/studio/avatar", azione: "Crea un avatar con una foto",
  },
  adlibrary: {
    nome: "Meta Ad Library", cosaFa: "da quanto gira un'ad, detto da Meta",
    href: "/integrazioni", azione: "Collega il token dell'Ad Library",
  },
};

export type Manca = { id: Collegamento; testo: string; href: string; azione: string };

/**
 * Cosa manca, fra quello che serve. L'ordine è quello dichiarato da chi
 * chiede: il primo della lista è il primo da sistemare.
 */
export function mancaPer(serve: Collegamento[], stato: Partial<StatoCollegamenti>): Manca[] {
  return [...new Set(serve)]
    .filter((c) => stato[c] !== true)
    .map((c) => ({
      id: c,
      testo: `${COLLEGAMENTI[c].nome}: ${COLLEGAMENTI[c].cosaFa}`,
      href: COLLEGAMENTI[c].href,
      azione: COLLEGAMENTI[c].azione,
    }));
}

/** Pronto, a metà (manca solo qualcosa di facoltativo), o fermo. */
export function prontezza(
  serve: Collegamento[], meglio: Collegamento[], stato: Partial<StatoCollegamenti>,
): { livello: "pronto" | "quasi" | "fermo"; blocchi: Manca[]; avvisi: Manca[] } {
  const blocchi = mancaPer(serve, stato);
  const avvisi = mancaPer(meglio.filter((m) => !serve.includes(m)), stato);
  return { livello: blocchi.length > 0 ? "fermo" : avvisi.length > 0 ? "quasi" : "pronto", blocchi, avvisi };
}
