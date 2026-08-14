import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { stiliEffettivi, type StileEffettivo } from "./stili-db";

// Quello che serve per governare le skill di stile da fuori: il catalogo
// effettivo, quanto ogni stile viene davvero usato, cosa è stato proposto e
// come si torna indietro.
//
// L'uso non è un dettaglio decorativo: dice quali skill contano. Cambiare uno
// stile con trenta progetti sopra è una decisione, cambiarne uno mai usato è
// un esperimento — e in pagina devono sembrare due cose diverse.

export type Proposta = {
  id: number; style_id: number | null; slug: string; brand: string | null;
  proposta: Record<string, unknown>; motivo: string; evidenza: Record<string, unknown>;
  stato: string; modello: string | null; creato_il: string; deciso_il: string | null;
};

export type Versione = {
  id: number; style_id: number; versione: number;
  motivo: string | null; autore: string | null; creato_il: string;
};

export type Uso = { progetti: number; generazioni: number; fallite: number };

export type Skills = {
  stili: StileEffettivo[];
  proposte: Proposta[];
  versioni: Record<number, Versione[]>;
  usi: Record<string, Uso>;
  errore?: string;
};

export async function leggiSkills(brand: string | null): Promise<Skills> {
  const vuoto: Skills = { stili: [], proposte: [], versioni: {}, usi: {} };
  try {
    const supabase = getServerSupabase();
    const stili = await stiliEffettivi(brand);

    const [propRes, verRes, progRes, jobRes] = await Promise.all([
      supabase.from("studio_style_proposte").select("*").order("id", { ascending: false }).limit(60),
      supabase.from("studio_style_versions")
        .select("id, style_id, versione, motivo, autore, creato_il")
        .order("versione", { ascending: false }).limit(300),
      supabase.from("studio_projects").select("id, style"),
      supabase.from("studio_jobs").select("status, studio_projects!inner(style)").limit(4000),
    ]);

    const versioni: Record<number, Versione[]> = {};
    for (const v of ((verRes.data as Versione[]) ?? [])) {
      (versioni[v.style_id] ??= []).push(v);
    }

    const usi: Record<string, Uso> = {};
    const tocca = (s: string | null) => (usi[s ?? "—"] ??= { progetti: 0, generazioni: 0, fallite: 0 });
    for (const p of ((progRes.data as { style: string | null }[]) ?? [])) tocca(p.style).progetti++;
    for (const j of ((jobRes.data as { status: string; studio_projects: { style: string | null } | { style: string | null }[] }[]) ?? [])) {
      const rel = Array.isArray(j.studio_projects) ? j.studio_projects[0] : j.studio_projects;
      const u = tocca(rel?.style ?? null);
      u.generazioni++;
      if (j.status === "failed" || j.status === "error") u.fallite++;
    }

    return { stili, proposte: ((propRes.data as Proposta[]) ?? []), versioni, usi };
  } catch (e) {
    return { ...vuoto, errore: (e as Error).message };
  }
}
