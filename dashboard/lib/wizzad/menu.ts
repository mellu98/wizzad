// Il menu di wizzad.ai, come nell'artefatto (componente «menu»).
//
// Crea (Ad video, Statiche, Contenuti), Libreria, Brand; in fondo
// «Impostazioni e costi». «Le tue ads», «Risultati» e il collegamento
// all'account pubblicitario restano fuori dalla V1 (call 3, circa 40:45).

export type Sezione = "crea" | "libreria" | "brand" | "impostazioni";

export type VoceMenu = {
  id: Sezione;
  etichetta: string;
  href: string;
  /** Un carattere solo, come nel mockup. */
  segno: string;
  sotto: { id: string; etichetta: string; href: string }[];
};

export const RADICE = "/wizzad";

export const MENU: VoceMenu[] = [
  {
    id: "crea", etichetta: "Crea", href: `${RADICE}`, segno: "◇",
    sotto: [
      { id: "ad-video", etichetta: "Ad video", href: `${RADICE}/ad-video` },
      { id: "statiche", etichetta: "Statiche", href: `${RADICE}/statiche` },
      { id: "contenuti", etichetta: "Contenuti", href: `${RADICE}/contenuti` },
    ],
  },
  { id: "libreria", etichetta: "Libreria", href: `${RADICE}/libreria`, segno: "▣", sotto: [] },
  { id: "brand", etichetta: "Brand", href: `${RADICE}/brand`, segno: "¶", sotto: [] },
];

export const PIEDE = { id: "impostazioni" as const, etichetta: "Impostazioni e costi", href: `${RADICE}/impostazioni` };

const sotto = (path: string, pref: string) => path === pref || path.startsWith(pref + "/");

/** La sezione accesa per un indirizzo. Un'ad in lavorazione sta sotto Crea · Ad video. */
export function sezioneDi(path: string): { sezione: Sezione; voce: string | null } {
  if (sotto(path, PIEDE.href)) return { sezione: "impostazioni", voce: null };
  if (sotto(path, `${RADICE}/libreria`)) return { sezione: "libreria", voce: null };
  if (sotto(path, `${RADICE}/brand`)) return { sezione: "brand", voce: null };
  if (sotto(path, `${RADICE}/ad`) || sotto(path, `${RADICE}/ad-video`)) return { sezione: "crea", voce: "ad-video" };
  for (const s of MENU[0].sotto) if (sotto(path, s.href)) return { sezione: "crea", voce: s.id };
  return { sezione: "crea", voce: null };
}
