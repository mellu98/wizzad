// La casa di chi entra: wizzad.ai. Puro ed edge-safe (lo legge il middleware).
//
// Il vecchio Studio ha un menu pieno di sezioni che wizzad.ai non ha, e chi
// entrava atterrava lì. Ora la casa è /wizzad; `WIZZAD_SOLO=0` riporta al
// vecchio Studio (interruttore per chi deve ancora lavorarci).
export const WIZZAD_SOLO = process.env.WIZZAD_SOLO !== "0";
export const CASA = WIZZAD_SOLO ? "/wizzad" : "/studio";

/**
 * Dove mandare una pagina del vecchio Studio quando wizzad.ai è la casa.
 * Solo gli ingressi: lo Studio dietro (avatar, editor, libreria) resta
 * raggiungibile dai link di wizzad, che ne usa ancora alcune stanze.
 */
export function rimbalzoWizzad(path: string): string | null {
  if (!WIZZAD_SOLO) return null;
  if (path === "/studio" || path === "/studio/crea") return "/wizzad";
  if (path === "/integrazioni") return "/wizzad/integrazioni";
  return null;
}
