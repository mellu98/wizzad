// Quali rotte stanno fuori dall'applicazione: la vetrina e la sua porta.
//
// Serve in tre posti che non si parlano fra loro: il middleware (deve
// lasciarle passare senza password), la topbar e il dock di Hermes (devono
// sparire: sono interfacce per chi è già dentro). Tenere l'elenco in un solo
// file evita che una pagina nuova sia pubblica per il middleware e coperta
// dalla topbar dell'app.

/** I prefissi pubblici. La radice è a parte: è esatta. */
export const PREFISSI_SITO = [
  "/sito",
  // Il modulo d'accesso è la porta fra i due mondi: pubblico come la vetrina,
  // e senza l'interfaccia dell'app addosso — topbar e dock parlano a chi è
  // già dentro.
  "/accedi",
  "/capacita",
  "/come-funziona",
  "/guide",
  "/confronto",
  "/trasparenza",
  "/prezzi",
  "/contatti",
];

export function sulSito(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (pathname === "/") return true;
  return PREFISSI_SITO.some((p) => pathname === p || pathname.startsWith(p + "/"));
}
