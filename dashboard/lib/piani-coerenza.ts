// Il listino si controlla da solo — la matematica, senza database.
//
// I piani stanno in tabella e si cambiano senza deploy: è la regola giusta, e
// ha un prezzo — una riga sbagliata non la vede nessun typecheck. Un piano
// pubblicato con il tetto AI a zero, o con il P&L acceso e nessuna
// integrazione che possa riempirlo, non fallisce: vende e basta, e il cliente
// scopre il buco dopo aver pagato.
//
// Puro: nessuna query, nessun I/O. Prove in `scripts/prova-piani.ts`.

export type Piano = {
  slug: string;
  nome: string;
  prezzo_mese: number;
  attivo: boolean;
  pubblico: boolean;
  gratuito: boolean;
  moduli: string[];
  funzioni: string[];
  tetto_ai: number | null;
  prova_giorni: number;
  crediti_settimane: number[];
  ciclo_giorni: number;
};

export type Rilievo = {
  slug: string;
  /** `blocca` = il cliente non può fare la cosa per cui paga. `verifica` = da guardare. */
  gravita: "blocca" | "verifica";
  cosa: string;
  /** L'azione concreta, non un consiglio generico. */
  rimedio: string;
};

/**
 * I rilievi su un listino, in ordine di quanto costano.
 *
 * `conGate` sono le funzioni che nel codice accendono davvero qualcosa, e
 * `umane` quelle consegnate da una persona: senza queste due liste il
 * controllo direbbe che «onboarding» è un buco, che è falso, e a furia di
 * falsi positivi nessuno lo guarderebbe più.
 */
export function rilieviListino(
  piani: Piano[],
  conGate: Record<string, string>,
  umane: Set<string>,
): Rilievo[] {
  const out: Rilievo[] = [];
  const vendibile = (p: Piano) => p.attivo && p.pubblico;

  for (const p of piani) {
    if (!p.attivo) continue;

    // Un piano vendibile che non apre nessuna stanza.
    if (vendibile(p) && p.moduli.length === 0) {
      out.push({ slug: p.slug, gravita: "blocca",
        cosa: "È in vendita e non apre nessun modulo: chi lo compra entra e non vede niente.",
        rimedio: "Dai al piano almeno un modulo, oppure toglilo dal pubblico." });
    }

    // Il P&L senza le sorgenti che lo riempiono. Non è un dettaglio: la
    // dashboard esiste, si apre, ed è vuota per sempre.
    if (p.moduli.includes("numeri") && !p.moduli.includes("commerce")) {
      out.push({ slug: p.slug, gravita: "blocca",
        cosa: "Ha i numeri ma non commerce: il P&L si apre e non ha da dove riempirsi (Shopify, Meta e WiDrop stanno in commerce).",
        rimedio: "Aggiungi «commerce» ai moduli, oppure togli «numeri»." });
    }

    // «Prova con tutto acceso» e il tetto a zero non fa provare niente:
    // è la regola già scritta per l'avvio della prova.
    if (p.prova_giorni > 0 && !(p.tetto_ai && p.tetto_ai > 0)) {
      out.push({ slug: p.slug, gravita: "blocca",
        cosa: `Offre ${p.prova_giorni} giorni di prova con il tetto AI a ${p.tetto_ai ?? 0}: in prova non si genera niente.`,
        rimedio: "Metti un tetto AI maggiore di zero, o togli la prova." });
    }

    // Il rubinetto: le settimane si contano su un ciclo di 28 giorni. Un mese
    // da 31 regalerebbe tre giorni di erogazione in più allo stesso prezzo.
    if (p.crediti_settimane.length > 0 && p.ciclo_giorni !== 28) {
      out.push({ slug: p.slug, gravita: "verifica",
        cosa: `Eroga crediti su un ciclo di ${p.ciclo_giorni} giorni invece di 28: le quote settimanali si sfasano dal ciclo.`,
        rimedio: "Riporta ciclo_giorni a 28, o dichiara quante settimane copre il ciclo." });
    }
    if (p.crediti_settimane.length > 0 && p.gratuito) {
      out.push({ slug: p.slug, gravita: "verifica",
        cosa: "È gratuito e ha il rubinetto acceso: regala generazione senza canone.",
        rimedio: "Svuota crediti_settimane, oppure togli «gratuito»." });
    }

    // Il rubinetto spento su un piano che si paga — ma solo se accanto c'è
    // un piano che invece eroga.
    //
    // Un listino tutto senza rubinetto è legittimo: il cliente porta la
    // propria chiave e paga solo il software. Segnalarlo produrrebbe un
    // rilievo su ogni riga, ed è il falso positivo sistematico che fa
    // smettere di guardare un controllo — la stessa trappola già evitata
    // sulla prova gratuita.
    //
    // Quello che invece va guardato è il piano **dispari**: in un listino
    // dove gli altri erogano, uno che costa e non eroga è quasi sempre un
    // residuo rimasto in vetrina, e chi lo compra paga e non genera niente.
    if (vendibile(p) && !p.gratuito && p.prezzo_mese > 0 && p.crediti_settimane.length === 0
        && piani.some((q) => q.slug !== p.slug && vendibile(q) && q.crediti_settimane.length > 0)) {
      out.push({ slug: p.slug, gravita: "verifica",
        cosa: `Costa ${p.prezzo_mese} € e non eroga nessun credito, mentre altri piani in vendita erogano: chi lo compra paga e non genera niente.`,
        rimedio: "Dai al piano delle quote settimanali, toglilo dal pubblico, o dichiara che è un listino con chiave propria del cliente." });
    }

    // Le etichette che non accendono niente.
    for (const f of p.funzioni) {
      if (conGate[f] || umane.has(f)) continue;
      out.push({ slug: p.slug, gravita: "verifica",
        cosa: `Dichiara «${f}», che nessuna rotta controlla: è un'etichetta, non una funzione.`,
        rimedio: "Aggiungi il gate nel codice, oppure togli la funzione dal piano." });
    }
  }

  // Un piano più caro che apre MENO stanze di uno più economico.
  //
  // Non è un errore di calcolo: è la scala che si rompe. Il cliente che sale
  // di piano si aspetta di trovare quello che aveva più altro, e scoprire che
  // ha perso una stanza è il momento in cui chiede il rimborso. Si segnala
  // come «verifica» e non come «blocca» perché a volte è voluto — due listini
  // paralleli per due pubblici diversi — ma voluto va detto, non dedotto.
  // La prova gratuita NON è un gradino della scala: ha tutto acceso apposta,
  // ed è per quello che si chiama prova. Confrontarci i piani a pagamento
  // produceva un rilievo su ognuno — il tipo di falso positivo sistematico
  // che fa smettere di guardare un controllo.
  const scala = piani.filter((p) => vendibile(p) && p.prezzo_mese > 0)
    .sort((a, b) => a.prezzo_mese - b.prezzo_mese);
  for (let i = 1; i < scala.length; i += 1) {
    const caro = scala[i];
    for (let j = 0; j < i; j += 1) {
      const meno = scala[j];
      if (meno.prezzo_mese >= caro.prezzo_mese) continue;
      const persi = meno.moduli.filter((m) => !caro.moduli.includes(m));
      if (persi.length === 0) continue;
      out.push({ slug: caro.slug, gravita: "verifica",
        cosa: `Costa più di «${meno.slug}» e non ha ${persi.join(", ")}: chi sale di piano perde una stanza.`,
        rimedio: `Aggiungi ${persi.join(", ")} a «${caro.slug}», o dichiara che sono due listini paralleli.` });
    }
  }

  // La stessa scala, letta sul rubinetto invece che sulle stanze.
  //
  // Un piano più caro che eroga MENO generazione di uno più economico è la
  // scala rotta nel punto che il cliente guarda per primo: compra il piano
  // sopra per generare di più, e genera di meno. È il caso di Ads AI (97 €,
  // zero crediti) contro il Piano A (79,90 €, 30 €), e il controllo taceva
  // perché guardava solo i moduli — che infatti sono gli stessi.
  const tap = (x: Piano) => x.crediti_settimane.reduce((a, b) => a + b, 0);
  for (let i = 1; i < scala.length; i += 1) {
    const caro = scala[i];
    for (let j = 0; j < i; j += 1) {
      const meno = scala[j];
      if (meno.prezzo_mese >= caro.prezzo_mese) continue;
      if (tap(caro) >= tap(meno)) continue;
      out.push({ slug: caro.slug, gravita: "verifica",
        cosa: `Costa più di «${meno.slug}» ed eroga ${tap(caro)} € contro ${tap(meno)} €: chi sale di piano genera di meno.`,
        rimedio: `Alza il rubinetto di «${caro.slug}» sopra quello di «${meno.slug}», o togli uno dei due dal pubblico.` });
    }
  }

  // Una funzione con l'interruttore che nessun piano vendibile possiede è
  // codice che nessuno può raggiungere: o manca a un listino, o è morto.
  const possedute = new Set(piani.filter(vendibile).flatMap((p) => p.funzioni));
  for (const [f, dove] of Object.entries(conGate)) {
    if (possedute.has(f)) continue;
    out.push({ slug: "—", gravita: "verifica",
      cosa: `«${f}» è controllata dal codice (${dove}) ma nessun piano in vendita ce l'ha: è chiusa a tutti.`,
      rimedio: "Aggiungila al piano che deve venderla." });
  }

  return out.sort((a, b) =>
    Number(b.gravita === "blocca") - Number(a.gravita === "blocca") || a.slug.localeCompare(b.slug));
}
