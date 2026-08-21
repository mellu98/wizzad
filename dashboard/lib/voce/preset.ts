// Come si parla, detto in italiano.
//
// I parametri di un motore vocale (stability, similarity_boost, style, speed)
// non significano niente per chi scrive un'ad: chiedergli «quanta stabilità
// vuoi?» produce due comportamenti, entrambi sbagliati — o li lascia com'erano
// e la voce resta piatta, o li muove a caso e la voce diventa un'altra
// persona. Qui si sceglie un MODO DI PARLARE e la mappatura la fa il codice.
//
// La stabilità è la manopola che conta, e va letta al contrario di come suona:
// alta = monotono e prevedibile, bassa = espressivo e variabile. È esattamente
// il motivo per cui la voce «da telegiornale» è il difetto numero uno — un
// default prudente suona morto.
//
// Solo dati e funzioni pure: questo file attraversa il confine client/server.

export type Prosodia = {
  id: string;
  nome: string;
  icon: string;
  /** quando si usa, detto a chi sceglie */
  quando: string;
  /** quanto varia il tono: più basso = più espressivo */
  stability: number;
  /** quanto resta aderente al timbro del clone */
  similarity_boost: number;
  /** quanta enfasi aggiunge il modello */
  style: number;
  /** velocità del parlato (1 = naturale) */
  speed: number;
};

export const PRESET_VOCE: Prosodia[] = [
  {
    id: "energico", nome: "Energico", icon: "⚡",
    quando: "Hook e CTA: apre alto e tiene su il ritmo. Il tono sale sulle parole che contano.",
    stability: 0.30, similarity_boost: 0.80, style: 0.65, speed: 1.08,
  },
  {
    id: "conversazionale", nome: "Conversazionale", icon: "💬",
    quando: "UGC e racconto: come se lo stessi dicendo a un amico. È il default, ed è quello che regge un'ad intera.",
    stability: 0.45, similarity_boost: 0.85, style: 0.40, speed: 1.0,
  },
  {
    id: "autorevole", nome: "Autorevole", icon: "◈",
    quando: "Meccanismo e prove: scandito, sicuro, senza fretta. Quando devi essere creduto, non simpatico.",
    stability: 0.62, similarity_boost: 0.88, style: 0.25, speed: 0.95,
  },
  {
    id: "confidenziale", nome: "Confidenziale", icon: "🤫",
    quando: "Confessioni e rivelazioni: voce bassa, vicina al microfono, quasi un segreto.",
    stability: 0.55, similarity_boost: 0.90, style: 0.50, speed: 0.92,
  },
];

export const PRESET_DEFAULT = "conversazionale";

export function preset(id: string | null | undefined): Prosodia {
  return PRESET_VOCE.find((p) => p.id === id) ?? PRESET_VOCE.find((p) => p.id === PRESET_DEFAULT)!;
}

/** I parametri veri da mandare al fornitore. */
export function parametriDi(id: string | null | undefined) {
  const p = preset(id);
  return {
    stability: p.stability,
    similarity_boost: p.similarity_boost,
    style: p.style,
    speed: p.speed,
    use_speaker_boost: true,
  };
}
