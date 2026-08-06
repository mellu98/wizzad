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
];

/** Gli shot nell'ordine di caricamento consigliato. */
export const ordinePriorita: Record<ShotProdotto["priorita"], number> = { essenziale: 0, consigliato: 1, extra: 2 };

export function shotById(id: string): ShotProdotto | undefined {
  return SHOT_PRODOTTO.find((s) => s.id === id);
}

/**
 * Le referenze d'identità: le foto da allegare quando il prodotto compare.
 * L'ordine conta — prima l'identità (fronte, tre quarti), poi la scala.
 */
export const SHOT_IDENTITA = ["packshot_fronte", "packshot_trequarti", "in_mano"] as const;
