// Che cosa È questo account: la risposta cambia come l'AI gli parla.
//
// Il tipo di attività sta in accounts.tipo_attivita (lo imposta
// l'onboarding, si corregge dalla Bibbia o dalle impostazioni) e da qui
// scende in TUTTO il contesto: il copy engine, l'adattamento delle ad di
// riferimento, la compilazione della Bibbia dalla landing, l'MCP. Un
// infobusiness a cui si scrive copy da e-commerce riceve unboxing e
// «contenuto della confezione» per un corso online: non è un dettaglio,
// è il copy sbagliato.
//
// Solo dati + funzioni pure: questo file attraversa il confine client/server
// (l'onboarding e il selettore in Bibbia leggono lo stesso catalogo).

export type TipoAttivita = {
  id: string;
  icon: string;
  nome: string;
  /** come si descrive chi sceglie questa risposta */
  cosa: string;
  /** cosa cambia nel prodotto, detto a chi sceglie */
  poi: string;
  /** la riga che entra nei prompt: come l'AI deve trattare questo brand */
  ai: string;
};

export const TIPI_ATTIVITA: TipoAttivita[] = [
  {
    id: "ecommerce", icon: "▤", nome: "Brand e-commerce",
    cosa: "Vendo prodotti fisici, in contrassegno o con carta.",
    poi: "P&L, tracking delle campagne, consegne COD e la fabbrica creativa.",
    ai: "Il brand vende PRODOTTI FISICI (e-commerce): il copy parla di un oggetto reale — meccanismo, materiali, uso quotidiano. La prova si vede: il prodotto in mano, il prima/dopo, la dimostrazione.",
  },
  {
    id: "infobusiness", icon: "◎", nome: "Infobusiness",
    cosa: "Vendo corsi, servizi o consulenza.",
    poi: "Creative e funnel al centro: niente logistica fra i piedi.",
    ai: "Il brand è un INFOBUSINESS: vende corsi, servizi o consulenza. Il «prodotto» è una trasformazione, non un oggetto — niente unboxing, niente confezione, niente linguaggio da pacco. La vendita la reggono il metodo (è lui il meccanismo unico), l'autorità di chi insegna e la prova dei risultati: casi, numeri, percorso di chi l'ha già fatto.",
  },
  {
    id: "personal-brand", icon: "◈", nome: "Personal brand",
    cosa: "La mia faccia e il mio nome sono il progetto.",
    poi: "Avatar, voce e storia al centro: l'ad parla come parli tu.",
    ai: "Il brand è un PERSONAL BRAND: la persona È il prodotto. Si scrive in prima persona, con la voce e le storie vere di quella persona; relazione e credibilità contano più delle caratteristiche. Mai parlarne in terza persona come fosse un'azienda.",
  },
  {
    id: "digitale", icon: "▣", nome: "Prodotti digitali",
    cosa: "Vendo software, template, preset, licenze.",
    poi: "Niente logistica: contano demo, casi d'uso e cosa comprende la licenza.",
    ai: "Il brand vende PRODOTTI DIGITALI: software, template, preset, asset o licenze. Non c'è confezione né spedizione — si mostra il prodotto MENTRE lavora (schermo, prima/dopo, tempo risparmiato). La vendita la reggono la dimostrazione d'uso, cosa comprende la licenza e gli aggiornamenti; l'obiezione tipica non è il prezzo ma «ci saprò fare» e «resterà aggiornato».",
  },
  {
    id: "agenzia", icon: "✦", nome: "Agenzia",
    cosa: "Lavoro sui brand dei miei clienti.",
    poi: "Più brand sotto lo stesso account, ognuno coi suoi dati e le sue chiavi.",
    ai: "L'account è un'AGENZIA: questo workspace descrive il BRAND DEL CLIENTE, non l'agenzia. La Bibbia e il contesto sono quelli del cliente: si scrive per quel brand, mai per l'agenzia che lo gestisce.",
  },
  {
    id: "prova", icon: "◍", nome: "Sto provando",
    cosa: "Voglio vedere cosa fa, non ho ancora un progetto qui dentro.",
    poi: "Nessun vincolo: giri, guardi, e se serve cambi risposta dalle impostazioni.",
    ai: "",
  },
];

export function tipoById(id: string | null | undefined): TipoAttivita | null {
  return TIPI_ATTIVITA.find((t) => t.id === id) ?? null;
}

/** La riga per i prompt. Tipo assente o «prova»: nessuna riga — meglio un
 *  contesto in meno che uno inventato. */
export function istruzioneTipo(id: string | null | undefined): string {
  return tipoById(id)?.ai ?? "";
}
