// Dove l'assistenza può mandarti.
//
// Un elenco chiuso, e non è una limitazione: è la ragione per cui i link
// funzionano. Se il modello potesse scrivere un href libero, prima o poi
// manderebbe a `/studio/nuovo-avatar` — una pagina che non esiste, in una
// risposta che sembra giusta. Qui sceglie una CHIAVE, e l'href lo mette il
// codice; una chiave che non conosciamo non diventa un bottone rotto:
// semplicemente non diventa un bottone.
//
// `modulo` dice a quale parte del prodotto appartiene: un bottone verso una
// pagina che il piano del cliente non comprende non va mostrato — è il modo
// più rapido di far sentire qualcuno fuori posto dentro un prodotto che paga.
//
// Solo dati: attraversa il confine client/server.

export type Destinazione = {
  href: string;
  /** l'etichetta di riserva, se il modello non ne propone una */
  label: string;
  /** il modulo richiesto (vedi lib/moduli.ts); assente = sempre visibile */
  modulo?: string;
};

export const DESTINAZIONI: Record<string, Destinazione> = {
  // Studio
  studio: { href: "/studio", label: "Vai allo Studio", modulo: "studio" },
  studio_avatar: { href: "/studio/avatar", label: "Apri gli avatar", modulo: "studio" },
  studio_voce: { href: "/studio/voce", label: "Clona la tua voce", modulo: "studio" },
  studio_framework: { href: "/studio/framework", label: "Scegli un framework", modulo: "studio" },
  studio_statiche: { href: "/studio/statiche", label: "Statiche in blocco", modulo: "studio" },
  studio_genera: { href: "/studio/genera", label: "Genera un'immagine", modulo: "studio" },
  studio_motori: { href: "/studio/motori", label: "Motori e budget", modulo: "studio" },
  studio_mcp: { href: "/studio/collegamenti", label: "Collega Claude (MCP)", modulo: "studio" },
  clipping: { href: "/clipping", label: "Apri il Clipping", modulo: "studio" },

  // Bibbia
  bibbia: { href: "/bibbia", label: "Apri la Bibbia", modulo: "studio" },
  bibbia_brand: { href: "/bibbia/00-brand-core", label: "Brand core", modulo: "studio" },
  bibbia_prodotto: { href: "/bibbia/01-product", label: "Prodotto / Offerta", modulo: "studio" },
  bibbia_avatar: { href: "/bibbia/02-avatar", label: "Avatar", modulo: "studio" },
  bibbia_competitor: { href: "/bibbia/03-competitor", label: "Competitor", modulo: "studio" },
  bibbia_strategia: { href: "/bibbia/04-strategia", label: "Strategia", modulo: "studio" },

  // Numeri
  domande: { href: "/domande", label: "Le domande", modulo: "pnl" },
  dashboard: { href: "/dashboard", label: "Dashboard P&L", modulo: "pnl" },
  ordini: { href: "/vendite/ordini", label: "Ordini", modulo: "pnl" },
  cod: { href: "/fulfillment", label: "Consegne COD", modulo: "pnl" },
  trackem: { href: "/trackem", label: "Track'em", modulo: "trackem" },
  trackem_setup: { href: "/trackem/setup", label: "Installa Track'em", modulo: "trackem" },
  trackem_soglie: { href: "/trackem/soglie", label: "Soglie CPA", modulo: "trackem" },
  trackem_ads: { href: "/trackem/ads", label: "Inserzioni", modulo: "trackem" },

  // Account e sistema
  integrazioni: { href: "/integrazioni", label: "Integrazioni" },
  integrazioni_kie: { href: "/integrazioni/kie", label: "Collega KIE" },
  integrazioni_claude: { href: "/integrazioni/claude", label: "Chiave Claude" },
  crediti: { href: "/crediti", label: "I miei crediti" },
  impostazioni: { href: "/impostazioni", label: "Impostazioni" },
  invita: { href: "/invita", label: "Invita e guadagna" },
  guide: { href: "/guide", label: "Le guide" },
  tools: { href: "/tools", label: "I tool", modulo: "tools" },
  hermes: { href: "/hermes", label: "Hermes", modulo: "hermes" },
};

/** L'elenco che riceve il modello: chiave — a cosa serve. */
export function elencoPerPrompt(): string {
  return Object.entries(DESTINAZIONI)
    .map(([k, d]) => `${k} → ${d.label} (${d.href})`)
    .join("\n");
}

export function destinazione(chiave: string | undefined | null): Destinazione | null {
  if (!chiave) return null;
  return DESTINAZIONI[chiave] ?? null;
}
