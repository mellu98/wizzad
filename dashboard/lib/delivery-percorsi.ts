// I percorsi e le loro tappe.
//
// Un percorso è la mappa delle call di una linea di prodotto. Ce n'è uno per
// linea perché un cliente mentorship e un Brand Ready non fanno le stesse
// cose: al primo insegniamo a trovare un prodotto, al secondo il prodotto lo
// costruiamo noi.
//
// Le tappe si scrivono a mano, e non è una mancanza: nessuno può indovinare
// come si consegna un done-for-you leggendo il percorso del mentorship. Un
// percorso senza tappe si DICHIARA vuoto — mostrargli la mappa di un altro
// significherebbe far fare al coach una call che quel cliente non deve fare.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export type TappaRiga = {
  id: number; percorso: string; codice: string; nome: string; fase: string;
  tipo: string; maturita: string; durata_min: number | null;
  settimana_da: number | null; settimana_a: number | null;
  criteri: string | null; pagina_id: number | null; ordine: number;
};

export type PercorsoRiga = {
  id: number; codice: string; nome: string; nota: string | null; ordine: number;
  tappe: TappaRiga[];
  /** quanti pacchetti vendono questo percorso, e quanti clienti attivi ci stanno dentro */
  pacchetti: string[];
  studenti: number;
};

export type Collegabile = { id: number; titolo: string; spazio: string };

export async function percorsi(): Promise<{
  percorsi: PercorsoRiga[];
  pagine: Collegabile[];
  /** tappe di percorsi che non esistono più in `del_percorsi`: si vedono, non si perdono */
  orfane: TappaRiga[];
}> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [pc, tp, pk, st, pg] = await Promise.all([
    supabase.from("del_percorsi").select("id, codice, nome, nota, ordine").eq("brand", brand).order("ordine"),
    supabase.from("del_tappe")
      .select("id, percorso, codice, nome, fase, tipo, maturita, durata_min, settimana_da, settimana_a, criteri, pagina_id, ordine")
      .eq("brand", brand).order("ordine"),
    supabase.from("del_pacchetti").select("codice, nome, linea").eq("brand", brand).eq("attivo", true).order("ordine"),
    supabase.from("del_studenti").select("pacchetto, stato").eq("brand", brand).eq("stato", "attivo"),
    supabase.from("kb_pagine").select("id, titolo, spazio_id, kb_spazi(nome)")
      .eq("brand", brand).eq("pubblicata", true).order("ordine"),
  ]);

  const tappe = ((tp.data as TappaRiga[]) ?? []);
  const pacchetti = ((pk.data as { codice: string; nome: string; linea: string | null }[]) ?? []);
  const studenti = ((st.data as { pacchetto: string }[]) ?? []);
  const lineaDi = new Map(pacchetti.map((p) => [p.codice, p.linea ?? "mentorship"]));

  const righe = ((pc.data as Omit<PercorsoRiga, "tappe" | "pacchetti" | "studenti">[]) ?? []).map((p) => ({
    ...p,
    tappe: tappe.filter((t) => (t.percorso ?? "mentorship") === p.codice),
    pacchetti: pacchetti.filter((k) => (k.linea ?? "mentorship") === p.codice).map((k) => k.nome),
    studenti: studenti.filter((s) => lineaDi.get(s.pacchetto) === p.codice).length,
  }));

  const codici = new Set(righe.map((p) => p.codice));
  return {
    percorsi: righe,
    orfane: tappe.filter((t) => !codici.has(t.percorso ?? "mentorship")),
    pagine: ((pg.data as { id: number; titolo: string; kb_spazi: { nome: string } | { nome: string }[] | null }[]) ?? [])
      .map((p) => ({
        id: p.id, titolo: p.titolo,
        spazio: (Array.isArray(p.kb_spazi) ? p.kb_spazi[0]?.nome : p.kb_spazi?.nome) ?? "",
      })),
  };
}
