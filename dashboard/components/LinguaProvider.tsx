"use client";

// La lingua per i componenti client.
//
// Il dizionario della lingua attiva viaggia una volta sola dal layout, e da lì
// `useT()` lo legge ovunque. Non c'è fetch, non c'è caricamento asincrono:
// tradurre un'etichetta non deve poter far comparire la pagina in due tempi.

import { createContext, useContext } from "react";
import { LINGUA_DEFAULT } from "@/lib/lingue";

type Ctx = { lingua: string; d: Record<string, string> };

const LinguaCtx = createContext<Ctx>({ lingua: LINGUA_DEFAULT, d: {} });

export function LinguaProvider({
  lingua, dizionario, children,
}: { lingua: string; dizionario: Record<string, string>; children: React.ReactNode }) {
  return <LinguaCtx.Provider value={{ lingua, d: dizionario }}>{children}</LinguaCtx.Provider>;
}

/** `t("Panoramica")` → la voce tradotta, o l'italiano se non c'è ancora. */
export function useT() {
  const { d } = useContext(LinguaCtx);
  return (testo: string) => d[testo] ?? testo;
}

/** L'id della lingua attiva, per chi deve decidere e non solo tradurre. */
export function useLingua() {
  return useContext(LinguaCtx).lingua;
}
