// Decide SENZA chiamare il modello se un task è troppo largo per una chiamata
// sola. Zero token: è un controllo di forma, non di merito.
//
// Serve a intercettare i task che finirebbero in timeout — "studia il
// competitor X", "analizza il mercato" — prima ancora di provarci.

const VERBI_LARGHI = [
  "studia", "analizza", "ricerca", "mappa", "confronta", "esamina",
  "compila", "ricostruisci", "indaga", "approfondisci", "audit",
];

// Segnali che il lavoro tocca più oggetti distinti (landing + offerta + recensioni…)
const OGGETTI = [
  "landing", "prelanding", "offerta", "prezzi", "recensioni", "sito",
  "funnel", "creativit", "annunci", "ads", "copy", "avatar", "competitor",
  "posizionamento", "bundle", "garanzia", "checkout", "upsell",
];

export function needsSplit(title: string, brief?: string | null): boolean {
  const text = `${title} ${brief ?? ""}`.toLowerCase();

  // Un sottotask non si spezza ancora.
  if (text.includes("[sottotask")) return false;

  const hasVerboLargo = VERBI_LARGHI.some((v) => text.includes(v));
  const oggettiTrovati = OGGETTI.filter((o) => text.includes(o)).length;

  // Verbo ampio + almeno due oggetti distinti = lavoro multi-parte.
  if (hasVerboLargo && oggettiTrovati >= 2) return true;

  // Un brief molto lungo descrive quasi sempre più lavori insieme.
  if ((brief?.length ?? 0) > 900) return true;

  // Elenchi puntati numerosi nel brief: sono già sottotask travestiti.
  const bullets = (brief?.match(/^\s*[-*\d]+[.)]?\s+/gm) ?? []).length;
  if (bullets >= 4) return true;

  return false;
}
