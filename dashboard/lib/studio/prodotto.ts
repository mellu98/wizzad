// Le referenze visuali del prodotto: quali foto servono e come scattarle.
//
// Il motivo è uno solo: nelle generazioni il prodotto deve essere IL TUO.
// Senza foto reali allegate, il modello inventa un bite generico — forma
// diversa, colore diverso — e la creative è da buttare dopo averla pagata.
// Con le foto giuste allegate come riferimento etichettato, il prodotto
// resta fedele in ogni frame.
//
// Solo dati: questo file attraversa il confine client/server. Le foto
// caricate stanno in `product_shots`; qui sta il catalogo di cosa serve.

export type ShotProdotto = {
  id: string;
  nome: string;
  icon: string;
  /** cosa sblocca questa foto: le creative che senza non si possono fare */
  perche: string;
  /** come scattarla: luce, fondo, angolo. Basta il telefono, fatto bene. */
  come: string;
  priorita: "essenziale" | "consigliato" | "extra";
  /** dove viene usata dal sistema */
  uso: string;
  /**
   * I tipi di attività a cui questo scatto serve. Assente = solo prodotto
   * fisico, che è il caso da cui nasce il catalogo.
   *
   * Un personal brand non ha un packshot: ha la sua faccia e la copertina del
   * lead magnet. Un prodotto digitale non ha una confezione: ha la schermata
   * mentre lavora. Chiedere a tutti la foto della scatola è il modo più
   * rapido di far chiudere la pagina.
   */
  tipi?: string[];
};

export const SHOT_PRODOTTO: ShotProdotto[] = [
  {
    id: "packshot_fronte",
    nome: "Packshot frontale",
    icon: "◼",
    perche: "È LA referenza d'identità: entra in quasi ogni generazione col prodotto. Senza, il modello inventa un bite che non è il tuo.",
    come: "Prodotto da solo su fondo neutro uniforme (bianco o grigio chiaro), luce da finestra laterale morbida, niente ombre dure, frontale in piano. Riempi il quadro: il prodotto grande, a fuoco, senza riflessi.",
    priorita: "essenziale",
    uso: "Allegata a ogni generazione di scena con «mani: prodotto» e a ogni «rifai» che sostituisce il prodotto.",
  },
  {
    id: "packshot_trequarti",
    nome: "Tre quarti",
    icon: "◆",
    perche: "Il frontale da solo non dice la forma: di tre quarti si legge profondità e spessore, e il modello smette di appiattirlo.",
    come: "Stesso set del frontale, prodotto ruotato di ~45°. Stessa luce, stesso fondo: le due foto devono sembrare sorelle.",
    priorita: "essenziale",
    uso: "Seconda referenza d'identità: insieme al frontale fissa la forma vera.",
  },
  {
    id: "in_mano",
    nome: "In mano",
    icon: "✋",
    perche: "Dà la scala. Senza, il prodotto nelle creative esce enorme o minuscolo — e la scala sbagliata si nota subito.",
    come: "Mano che tiene il prodotto all'altezza del petto, palmo verso la camera, luce naturale. Unghie curate, niente anelli vistosi: la mano è una comparsa, non la protagonista.",
    priorita: "essenziale",
    uso: "Referenza per le scene UGC e unboxing in cui il prodotto è tenuto e mostrato.",
  },
  {
    id: "confezione",
    nome: "Confezione",
    icon: "📦",
    perche: "L'unboxing è uno dei formati che converte di più, e la scatola generata mai assomiglia alla vera.",
    come: "Scatola chiusa frontale su fondo neutro + una seconda foto aperta col prodotto dentro. Etichetta leggibile e dritta.",
    priorita: "essenziale",
    uso: "Scene di unboxing e arrivo del pacco.",
  },
  {
    id: "macro_dettaglio",
    nome: "Macro del materiale",
    icon: "🔍",
    perche: "Sblocca lo stile ASMR e i b-roll VSL: il dettaglio ravvicinato che ferma il pollice. E dice al modello di che materiale è fatto.",
    come: "Più vicino che puoi tenendo il fuoco (modalità macro del telefono), luce radente di taglio che rivela la texture, un dettaglio solo per foto: la superficie, il bordo, l'incastro.",
    priorita: "consigliato",
    uso: "Stili ASMR macro e VSL b-roll; referenza di materiale per tutte le generazioni.",
  },
  {
    id: "comodino",
    nome: "Sul comodino",
    icon: "🌙",
    perche: "Il contesto d'uso naturale del prodotto: la scena notte è il set di metà delle ads sul sonno.",
    come: "Prodotto sul comodino con luce da abat-jour calda, camera in penombra dietro, angolo leggermente dall'alto. La foto può essere «vera»: un comodino vero, con le sue cose.",
    priorita: "consigliato",
    uso: "Scene di contesto notturno; il modello copia luce e atmosfera reali.",
  },
  {
    id: "in_uso",
    nome: "In uso",
    icon: "😴",
    perche: "Come si indossa/usa davvero: il gesto che il modello non può indovinare. Le clip dell'uso sbagliato sono la prima causa di rifacimenti.",
    come: "La sequenza del gesto in 2-3 foto: prima di metterlo, mentre si mette, indossato. Anche mezzo volto va bene se non vuoi mostrare il viso.",
    priorita: "consigliato",
    uso: "Referenza del gesto per le scene di dimostrazione.",
  },
  {
    id: "retro_etichetta",
    nome: "Retro ed etichetta",
    icon: "🏷",
    perche: "Nei primi piani il modello inventa scritte a caso: con la foto vera, testo e marchio restano leggibili e giusti.",
    come: "Retro del prodotto e/o etichetta in piano, luce uniforme senza riflessi, testo perfettamente a fuoco.",
    priorita: "extra",
    uso: "Primi piani dove l'etichetta è visibile.",
  },
  {
    id: "scala",
    nome: "Accanto a un oggetto comune",
    icon: "🪙",
    perche: "Una seconda àncora di scala oltre alla mano: utile negli still-life dove la mano non c'è.",
    come: "Prodotto accanto a una moneta, una tazzina o uno smartphone, dall'alto, fondo neutro.",
    priorita: "extra",
    uso: "Still-life e packshot ambientati.",
  },

  // ── Personal brand: la persona è il prodotto ──────────────────────────
  {
    id: "ritratto_volto",
    nome: "Ritratto frontale",
    icon: "◉",
    perche: "È LA referenza d'identità di un personal brand: entra in ogni generazione col tuo volto. Senza, ogni clip ha una faccia leggermente diversa — e si vede.",
    come: "Volto frontale, luce da finestra davanti a te (mai dietro), sfondo semplice, espressione neutra. Nitida, senza filtri e senza occhiali da sole.",
    priorita: "essenziale",
    uso: "Referenza d'identità: si allega alle generazioni e alla creazione dell'avatar.",
    tipi: ["personal-brand"],
  },
  {
    id: "mezzo_busto",
    nome: "Mezzo busto in ambiente",
    icon: "▣",
    perche: "Dice come ti vesti e dove stai: è ciò che rende le clip riconoscibilmente tue invece che di uno qualunque.",
    come: "Dalla vita in su nell'ambiente dove lavori davvero (studio, ufficio, casa). Stessa luce del ritratto, guarda in camera.",
    priorita: "essenziale",
    uso: "Referenza di look e ambiente per le scene parlate.",
    tipi: ["personal-brand"],
  },
  {
    id: "al_lavoro",
    nome: "Mentre lavori",
    icon: "✍",
    perche: "La prova visiva di quello che fai: serve nelle scene di autorità, dove raccontare non basta.",
    come: "Tu che fai la cosa che insegni: al computer, davanti a una lavagna, con un cliente, sul palco. Anche di tre quarti, anche non guardando in camera.",
    priorita: "consigliato",
    uso: "Scene di autorità e b-roll.",
    tipi: ["personal-brand", "infobusiness"],
  },

  // ── Lead magnet e materiali: chi cattura contatti prima di vendere ─────
  {
    id: "cover_lead_magnet",
    nome: "Copertina del lead magnet",
    icon: "◪",
    perche: "Il lead magnet nelle ads si VEDE: la guida, il video, la checklist. Senza la copertina vera il modello ne inventa una, e il pubblico scarica una cosa che poi non riconosce.",
    come: "La copertina così com'è (screenshot o export), in piano e leggibile. Se ne hai più d'uno, caricali tutti: una foto per lead magnet.",
    priorita: "essenziale",
    uso: "Scene in cui si mostra ciò che si regala; mockup e statiche.",
    tipi: ["infobusiness", "personal-brand", "digitale"],
  },
  {
    id: "schermata_prodotto",
    nome: "Schermata del prodotto",
    icon: "▤",
    perche: "Per ciò che vive su uno schermo, la schermata È il packshot: è l'unica prova che il prodotto esiste e fa quello che dici.",
    come: "Schermata pulita di ciò che si compra — area membri, dashboard, template aperto — a piena risoluzione, senza dati personali visibili.",
    priorita: "essenziale",
    uso: "Referenza d'identità del prodotto digitale: si allega alle generazioni che lo mostrano.",
    tipi: ["digitale", "infobusiness"],
  },
  {
    id: "prima_dopo_schermo",
    nome: "Prima / dopo",
    icon: "◐",
    perche: "La dimostrazione che regge da sola: due schermate accostate dicono in un secondo quello che il copy spiega in dieci.",
    come: "Due schermate dello stesso lavoro, prima e dopo l'uso del prodotto. Stessa inquadratura, stesso zoom: il confronto deve essere onesto.",
    priorita: "consigliato",
    uso: "Scene di dimostrazione e statiche di confronto.",
    tipi: ["digitale", "infobusiness"],
  },
  {
    id: "prova_risultato",
    nome: "Prova di un risultato",
    icon: "◈",
    perche: "Screenshot di un risultato vero (con permesso): è il materiale della sezione «prove», e inventarlo non è un'opzione.",
    come: "Screenshot reale di un risultato o di un messaggio di un cliente, con i dati sensibili coperti. Come sta, senza ritocchi: se sembra rifatto non convince.",
    priorita: "consigliato",
    uso: "Scene di prova sociale e statiche con testimonianza.",
    tipi: ["infobusiness", "personal-brand", "digitale"],
  },
];

/** Gli shot nell'ordine di caricamento consigliato. */
export const ordinePriorita: Record<ShotProdotto["priorita"], number> = { essenziale: 0, consigliato: 1, extra: 2 };

export function shotById(id: string): ShotProdotto | undefined {
  return SHOT_PRODOTTO.find((s) => s.id === id);
}

/** Gli scatti che servono a QUESTO tipo di attività. */
export function shotPerTipo(tipo: string | null | undefined): ShotProdotto[] {
  const t = tipo ?? "";
  const noti = ["ecommerce", "infobusiness", "personal-brand", "digitale"];
  // Chi non ha ancora detto cosa fa vede il catalogo del prodotto fisico: è
  // il caso più comune, e cambia da solo appena sceglie.
  const chiave = noti.includes(t) ? t : "ecommerce";
  return SHOT_PRODOTTO.filter((s) => (s.tipi ? s.tipi.includes(chiave) : chiave === "ecommerce"));
}

/**
 * Le referenze d'IDENTITÀ per tipo: quelle che si allegano alle generazioni.
 *
 * Non sono «le più belle»: sono quelle senza cui il modello inventa la cosa
 * sbagliata. Per un e-commerce è il prodotto, per un digitale è la schermata.
 * Un personal brand non è qui: la sua identità sono le foto dell'avatar, che
 * hanno già il loro posto e il loro meccanismo.
 */
export function shotIdentitaPerTipo(tipo: string | null | undefined): readonly string[] {
  switch (tipo) {
    case "personal-brand": return [];
    case "digitale": return ["schermata_prodotto", "prima_dopo_schermo"];
    case "infobusiness": return ["schermata_prodotto", "cover_lead_magnet"];
    default: return SHOT_IDENTITA;
  }
}

/**
 * Le referenze d'identità: le foto da allegare quando il prodotto compare.
 * L'ordine conta — prima l'identità (fronte, tre quarti), poi la scala.
 */
export const SHOT_IDENTITA = ["packshot_fronte", "packshot_trequarti", "in_mano"] as const;

// ── Le varianti: una foto vera, altre inquadrature ───────────────────────
//
// Una foto sola del prodotto sblocca poche scene; farne sei col telefono
// costa un pomeriggio. Da uno scatto buono il modello ne ricava le altre
// inquadrature tenendo IL PRODOTTO IDENTICO — è lo stesso meccanismo dei
// riferimenti d'avatar, applicato all'oggetto.
//
// Regola ferma, ed è il motivo per cui ogni variante nasce marcata: una
// variante è GENERATA, non fotografata. Va benissimo come referenza di
// contesto (l'ambiente, la luce, la scena); come referenza d'IDENTITÀ resta
// meglio la foto vera — se il modello sbaglia un dettaglio lì, quel dettaglio
// sbagliato entra in tutte le generazioni successive.

export type VarianteProdotto = {
  id: string;
  nome: string;
  icon: string;
  /** cosa sblocca, detto a chi preme */
  perche: string;
  /** il prompt per il modello, in inglese */
  prompt: string;
};

/** La riga che tiene onesto il prodotto: si antepone a ogni variante. */
export const FEDELE =
  "Keep the product EXACTLY as in the reference image: same shape, same proportions, " +
  "same colors, same label and text, same material. Do not redesign, do not add or " +
  "remove details, do not invent writing. Photographic, realistic, high detail.";

export const VARIANTI_PRODOTTO: VarianteProdotto[] = [
  {
    id: "fondo_pulito", nome: "Fondo pulito", icon: "◻",
    perche: "Il packshot da catalogo: fondo neutro, luce da studio. Serve a ritagliarlo e a metterlo ovunque.",
    prompt: "Studio packshot on a clean seamless light grey background, soft diffused key light from the left, gentle shadow under the product, centered, product filling the frame.",
  },
  {
    id: "tre_quarti", nome: "Tre quarti", icon: "◆",
    perche: "La forma vera: di tre quarti si legge lo spessore, e il modello smette di appiattirlo.",
    prompt: "Same product rotated about 45 degrees (three-quarter view), same studio lighting and background as a product catalog shot.",
  },
  {
    id: "macro", nome: "Macro del materiale", icon: "🔍",
    perche: "Il dettaglio ravvicinato che ferma il pollice: sblocca ASMR e b-roll.",
    prompt: "Extreme close-up macro shot of the product surface and edge, raking side light revealing texture and material, shallow depth of field.",
  },
  {
    id: "in_mano", nome: "In mano", icon: "✋",
    perche: "Dà la scala. Senza, nelle creative il prodotto esce enorme o minuscolo.",
    prompt: "A hand holding the product at chest height, palm toward camera, natural window light, neutral home background, the product clearly visible and in focus.",
  },
  {
    id: "ambiente", nome: "In ambiente", icon: "🏠",
    perche: "Il contesto d'uso: una scena vera invece del fondo bianco.",
    prompt: "The product placed in a real everyday interior that fits its use (bathroom shelf, desk, bedside table), natural daylight, shallow depth of field, lifestyle photography.",
  },
  {
    id: "notte", nome: "Luce notturna", icon: "🌙",
    perche: "La scena notte è il set di metà delle ads sul sonno e sul riposo.",
    prompt: "The product on a bedside table lit by a warm bedside lamp, dark bedroom in the background, slight high angle, cozy nighttime mood.",
  },
];

export function varianteById(id: string): VarianteProdotto | undefined {
  return VARIANTI_PRODOTTO.find((v) => v.id === id);
}
