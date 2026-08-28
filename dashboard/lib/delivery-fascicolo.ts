// Il fascicolo di un cliente.
//
// Una pagina che risponde a una domanda sola: **domani questo cliente lo
// segue un altro coach — cosa deve sapere?**
//
// Non è la stessa cosa di «come sta andando». Le call si leggono dalla
// lista; quello che un estraneo non può ricostruire da solo è il debito
// aperto, la call mai fissata, la trascrizione che manca e i buchi nel
// percorso. Quelle cose stanno in cima, e in un testo che si copia.
//
// La lettura è la stessa per la plancia e per il coach: cambia solo chi può
// aprirla. `perCoach` non è un filtro di comodo — è il confine: un coach che
// chiede il fascicolo di un cliente non suo riceve `null`, come se non
// esistesse.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { buchi, riassunto, giorniNelPercorso, prossimaTappa, consulenze,
         type DatiFascicolo, type Tappa } from "@/lib/delivery-conti";

export type CallFascicolo = {
  id: number;
  quando: string;
  stato: string;
  tipo: string;
  tappa: string | null;
  tappa_nome: string | null;
  durata_min: number | null;
  fathom_url: string | null;
  registrazione: string | null;
  recap_inviato: boolean;
  note: string | null;
  /** la trascrizione c'è, ed è stata letta? */
  trascrizione: { id: number; stato: string } | null;
  verifica: { coperti?: unknown[]; mancanti?: unknown[] } | null;
};

export type Fascicolo = {
  studente: {
    id: number; nome: string; stato: string; pacchetto: string; pacchetto_nome: string;
    percorso: string | null; profilo: string; coach: string | null; coach_id: number | null;
    email: string | null; whatsapp: string | null; note: string | null;
    iniziato_il: string | null; scade_il: string | null; tappa_iniziale: string | null;
    sito_url: string | null; store_url: string | null; drive_url: string | null;
    gruppo_url: string | null; skool_url: string | null;
  };
  conti: ReturnType<typeof consulenze>;
  prossima: ReturnType<typeof prossimaTappa>;
  giorni: number | null;
  prossimaInCalendario: string | null;
  call: CallFascicolo[];
  aperte: { id: number; titolo: string; dettaglio: string | null; scadenza: string | null; fonte: string }[];
  buchi: ReturnType<typeof buchi>;
  /** i coach che l'hanno seguito, dal primo */
  passaggi: { coach: string; dal: string | null; stato: string }[];
  /** il testo da incollare a chi lo prende in mano */
  consegne: string;
};

export async function fascicolo(id: number, perCoach?: number): Promise<Fascicolo | null> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const { data: sRaw } = await supabase.from("del_studenti")
    .select("*").eq("brand", brand).eq("id", id).maybeSingle();
  const s = sRaw as (Fascicolo["studente"] & { coach_id: number | null }) | null;
  if (!s) return null;
  // Il confine: un coach che chiede un cliente non suo riceve `null`, non un
  // rifiuto — un rifiuto direbbe comunque che quel cliente esiste.
  if (perCoach != null && s.coach_id !== perCoach) return null;

  const [ca, tp, tr, tk, pk, co, as] = await Promise.all([
    supabase.from("del_call")
      .select("id, quando, stato, tipo, tappa_id, durata_min, fathom_url, registrazione, recap_inviato, note, verifica")
      .eq("brand", brand).eq("studente_id", id).order("quando"),
    supabase.from("del_tappe").select("id, codice, nome, fase, settimana_da, settimana_a, tipo, maturita, durata_min, criteri, percorso")
      .eq("brand", brand).order("ordine"),
    supabase.from("del_trascrizioni").select("id, call_id, stato").eq("brand", brand).eq("studente_id", id),
    supabase.from("team_task").select("id, titolo, dettaglio, scadenza, fonte")
      .eq("brand", brand).eq("studente_id", id).eq("stato", "aperta")
      .order("scadenza", { ascending: true, nullsFirst: false }),
    supabase.from("del_pacchetti").select("codice, nome, linea, call_incluse, durata_giorni").eq("brand", brand),
    supabase.from("del_coach").select("id, nome").eq("brand", brand),
    supabase.from("del_assegnazioni").select("coach_id, assegnato_il, stato")
      .eq("brand", brand).eq("studente_id", id).order("assegnato_il"),
  ]);

  const tappe = ((tp.data as (Tappa & { id: number; percorso: string | null })[]) ?? []);
  const perId = new Map(tappe.map((t) => [t.id, t]));
  const pacchetti = new Map(((pk.data as { codice: string; nome: string; linea: string | null; call_incluse: number | null; durata_giorni: number | null }[]) ?? [])
    .map((p) => [p.codice, p]));
  const nomiCoach = new Map(((co.data as { id: number; nome: string }[]) ?? []).map((c) => [c.id, c.nome]));
  const mio = pacchetti.get(s.pacchetto) ?? null;
  const linea = mio?.linea ?? "mentorship";
  const percorso = tappe.filter((t) => (t.percorso ?? "mentorship") === linea);

  const perCall = new Map(((tr.data as { id: number; call_id: number | null; stato: string }[]) ?? [])
    .filter((x) => x.call_id).map((x) => [x.call_id as number, x]));

  const call: CallFascicolo[] = ((ca.data as { id: number; quando: string; stato: string; tipo: string;
      tappa_id: number | null; durata_min: number | null; fathom_url: string | null;
      registrazione: string | null; recap_inviato: boolean; note: string | null;
      verifica: Fascicolo["call"][number]["verifica"] }[]) ?? [])
    .map((c) => {
      const t = c.tappa_id ? perId.get(c.tappa_id) : null;
      const tx = perCall.get(c.id) ?? null;
      return {
        id: c.id, quando: c.quando, stato: c.stato, tipo: c.tipo,
        tappa: t?.codice ?? null, tappa_nome: t?.nome ?? null,
        durata_min: c.durata_min, fathom_url: c.fathom_url, registrazione: c.registrazione,
        recap_inviato: c.recap_inviato, note: c.note,
        trascrizione: tx ? { id: tx.id, stato: tx.stato } : null,
        verifica: c.verifica,
      };
    });

  const fatte = call.filter((c) => c.stato === "fatta");
  const futura = call.find((c) => c.stato === "programmata" && new Date(c.quando) >= new Date());
  const perProssima = call.map((c) => ({ id: c.id, tappa: c.tappa, quando: c.quando, stato: c.stato }));
  const prossima = prossimaTappa(percorso, perProssima, s.tappa_iniziale);
  const conti = consulenze(fatte.length, (s as unknown as { consulenze_acquistate: number | null }).consulenze_acquistate,
    mio ? { codice: mio.codice, nome: mio.nome, linea: mio.linea ?? "mentorship", call_incluse: mio.call_incluse, durata_giorni: mio.durata_giorni } : null);

  const aperte = ((tk.data as { id: number; titolo: string; dettaglio: string | null; scadenza: string | null; fonte: string }[]) ?? []);
  const iBuchi = buchi(percorso, fatte.map((c) => ({ tappa: c.tappa, quando: c.quando })));

  const materiali = ([
    ["sito", s.sito_url], ["store", s.store_url], ["cartella", s.drive_url],
    ["gruppo", s.gruppo_url], ["Skool", s.skool_url],
  ] as [string, string | null][]).filter(([, u]) => !!u).map(([cosa, url]) => ({ cosa, url: url! }));

  const dati: DatiFascicolo = {
    nome: s.nome, stato: s.stato, pacchetto: mio?.nome ?? s.pacchetto, percorso: linea,
    coach: s.coach_id ? nomiCoach.get(s.coach_id) ?? null : null,
    iniziato_il: s.iniziato_il, giorni: giorniNelPercorso(s.iniziato_il),
    call_fatte: fatte.length, call_rimaste: conti.rimaste,
    prossima: prossima.tappa ? { codice: prossima.tappa.codice, nome: prossima.tappa.nome } : null,
    prossima_call: futura?.quando ?? null,
    ultima_call: fatte.length ? fatte[fatte.length - 1].quando : null,
    call: fatte.map((c) => ({ quando: c.quando, tappa: c.tappa, nome: c.tappa_nome, trascrizione: !!c.trascrizione })),
    aperte: aperte.map((a) => ({ titolo: a.titolo, scadenza: a.scadenza, fonte: a.fonte })),
    materiali, note: s.note, buchi: iBuchi,
  };

  return {
    studente: { ...s, pacchetto_nome: mio?.nome ?? s.pacchetto, percorso: linea, coach: dati.coach },
    conti, prossima, giorni: dati.giorni,
    prossimaInCalendario: futura?.quando ?? null,
    // Dalla più recente: aprendo un fascicolo si cerca l'ultima cosa
    // successa, non la prima.
    call: [...call].reverse(),
    aperte, buchi: iBuchi,
    passaggi: ((as.data as { coach_id: number; assegnato_il: string | null; stato: string }[]) ?? [])
      .map((a) => ({ coach: nomiCoach.get(a.coach_id) ?? "—", dal: a.assegnato_il, stato: a.stato })),
    consegne: riassunto(dati),
  };
}
