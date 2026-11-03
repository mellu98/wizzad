// Gli stati che WiDrop manda, e come diventano lo stato COD di un ordine.
//
// Puro: nessuna query. Lo usano l'import incollato (app/api/widrop/import) e,
// copiato parola per parola fra i marcatori `<stati-widrop>`, il webhook
// (supabase/functions/widrop-webhook): l'Edge Function non può importare da
// dashboard/, e scripts/prova-widrop-stati.ts controlla che le due copie
// siano identiche.
//
// Le regole sono misurate sui 17.840 eventi veri (5/07–28/10/2026, circa 80
// ordini), non dedotte dai nomi:
//
// - CLOSED arriva subito dopo NEW, PRIMA che il pacco sia dato a BRT: è
//   l'ordine confermato da WiDrop (l'alternativa è CANCELED). Tradotto come
//   «consegnato», dava fatturato a ordini mai partiti — e i 1.197 «in viaggio»
//   arrivati dopo venivano respinti come retrocessioni;
// - RITIRATA arriva prima di PARTITA: è il corriere che ritira il pacco in
//   magazzino, non il cliente che lo ritira in filiale;
// - WiDrop rimanda lo stesso stato decine di volte: un evento non è un fatto
//   nuovo, e la data di uno stato è la prima volta che è arrivato;
// - lo stato vuoto (5.113 eventi) arriva fra la conferma e la spedizione: è
//   un segnale di vita, non uno stato;
// - un RIFIUTA è un reso, non un annullato (decisione del CEO, 3/11/2026):
//   il pacco è partito e torna indietro, quindi spedizione e rientro sono
//   pagati. Da annullato non costava niente. CANCELED/ANNULLATO restano
//   annullati: lì il pacco non è mai partito.
//
// «Consegnato» è il solo stato che fa fatturato, quindi è il più stretto: una
// dicitura che non conosciamo resta non tradotta e si vede nella nota, invece
// di diventare un incasso. Per questo EVASO non è più «consegnato» (mai
// arrivato, e nella logistica italiana vuol dire «spedito dal magazzino»).

// <stati-widrop>
export type StatoCod = "pending" | "shipped" | "giacenza" | "delivered" | "returned" | "cancelled";

// L'ordine conta: la prima regola che aggancia decide.
const REGOLE_WIDROP: [RegExp, StatoCod][] = [
  [/NON CONSEGNAT|MANCATA CONSEGNA/, "shipped"], // un tentativo fallito, il pacco è ancora in giro
  [/RIFIUT/, "returned"], // rifiutato alla porta: partito e torna indietro, spedizione e rientro pagati
  [/ANNULLAT|CANCEL/, "cancelled"], // annullato prima di partire: niente spedizione
  [/\bRESO\b|RIENTR|RETURN/, "returned"], // \b: «PRESO IN CARICO» non è un reso
  [/NO_SHOW|GIACENZ/, "giacenza"],
  [/^(CONSEGNAT[AO]|DELIVERED)\b/, "delivered"],
  [/^(NEW|NUOVO|WORKING|CLOSED)$/, "pending"], // CLOSED = confermato, non consegnato
  [/PARTITA|SPEDIT|SPEDIZ|BRT|TRASMESS|SHIP|TRANSIT|FILIALE|LAVORAZIONE|CONSEGNA|AVVISO|ASSENTE|RITIRAT|RIMANDA|CHIUSO|FORZA MAGGIORE|SCIOPERO|SCONOSC|INESISTENT|INDIRIZ/, "shipped"],
];

export function statoWidrop(raw: string | null | undefined): StatoCod | null {
  const s = (raw ?? "").trim().toUpperCase();
  if (!s) return null;
  for (const [re, stato] of REGOLE_WIDROP) if (re.test(s)) return stato;
  return null;
}

export const RANGO_COD: Record<StatoCod, number> = { pending: 0, shipped: 1, giacenza: 2, delivered: 3, returned: 3, cancelled: 3 };
export const FINALI_COD: ReadonlySet<string> = new Set(["delivered", "returned", "cancelled"]);

// Cosa fa un evento a un ordine che sta in `attuale`. Un esito finale passa
// sempre (anche sopra un altro esito); uno di transito solo se non torna
// indietro. Lo stesso stato non riscrive niente: la sua data resta la prima.
export function passoCod(attuale: string | null, nuovo: StatoCod): "aggiorna" | "uguale" | "indietro" {
  if (attuale === nuovo) return "uguale";
  if (FINALI_COD.has(nuovo)) return "aggiorna";
  const rango = RANGO_COD[(attuale ?? "pending") as StatoCod] ?? 0;
  return rango > RANGO_COD[nuovo] ? "indietro" : "aggiorna";
}
// </stati-widrop>

// Rigioca la storia di un ordine con le stesse regole del webhook. Gli eventi
// vanno in ordine di arrivo; `dal` è l'arrivo dell'evento che ha portato lo
// stato finale, cioè la prima volta che quello stato è stato detto.
export function rigiocaStoria(
  attuale: string | null,
  eventi: { raw: string | null; at: string }[],
): { stato: StatoCod; dal: string } | null {
  let stato = attuale;
  let esito: { stato: StatoCod; dal: string } | null = null;
  for (const e of eventi) {
    const nuovo = statoWidrop(e.raw);
    if (!nuovo || passoCod(stato, nuovo) !== "aggiorna") continue;
    stato = nuovo;
    esito = { stato: nuovo, dal: e.at };
  }
  return esito;
}
