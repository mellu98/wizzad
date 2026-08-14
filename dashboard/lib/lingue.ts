// Le lingue in cui il sistema produce contenuto.
//
// Non è la lingua dell'interfaccia: è la lingua di ciò che il pubblico legge e
// sente — speech, copy delle scene, sottotitoli, testo sulle statiche, voce.
// L'interfaccia resta in italiano perché la usa chi gestisce, non chi compra.
//
// Tre cose vivono qui e non nei prompt sparsi:
//
//   1. **la densità**: quante parole entrano in un secondo di parlato cambia
//      con la lingua. Il tedesco impacchetta in parole lunghe, lo spagnolo in
//      parole corte e veloci. Senza il fattore, il contatore direbbe «hai
//      spazio per altre dodici parole» e la clip uscirebbe accelerata;
//   2. **il registro**: come si scrive un'ad in quella lingua, e cosa NON si
//      fa (il portoghese europeo e quello brasiliano non sono la stessa lingua
//      per chi vende: cambiano pronome, tempi verbali e prezzo percepito);
//   3. **la voce**: quale codice vuole ElevenLabs, che non distingue pt-PT da
//      pt-BR e va istruito con la scelta della voce, non col codice.
//
// Solo dati: questo file attraversa il confine client/server.

export type Lingua = {
  id: string;
  /** come si chiama in italiano, nella tendina */
  nome: string;
  /** come si chiama nella propria lingua: chi la parla la riconosce prima */
  nativo: string;
  bandiera: string;
  /** locale per Intl (date, valute) */
  locale: string;
  /**
   * Densità di parole rispetto all'inglese, che è la base della tabella
   * durata→parole in `lib/studio/prompting.ts`.
   *
   * Sono stime dichiarate, non misure: vengono dai rapporti tipici di
   * espansione in traduzione. Servono a non far accelerare il parlato, non a
   * essere esatte al decimo.
   */
  densita: number;
  /** codice ElevenLabs (ISO 639-1). pt-BR non esiste: si sceglie con la voce. */
  voce: string;
  /** la riga che entra nel prompt: come si scrive un'ad in questa lingua */
  registro: string;
};

export const LINGUE: Lingua[] = [
  {
    id: "it", nome: "Italiano", nativo: "Italiano", bandiera: "🇮🇹", locale: "it-IT",
    densita: 0.8, voce: "it",
    registro:
      "Italiano parlato vero, colloquiale, frasi corte. Dai del tu. Prezzi in euro. " +
      "Il pagamento alla consegna è una leva di fiducia, non un dettaglio logistico. " +
      "Zero claim medici assoluti: mai «cura», «elimina per sempre», «guarisce».",
  },
  {
    id: "en", nome: "Inglese", nativo: "English", bandiera: "🇬🇧", locale: "en-GB",
    densita: 1,
    voce: "en",
    registro:
      "Plain spoken English, short sentences, second person. Prices in the local currency of the market. " +
      "No absolute medical claims: never «cures», «eliminates forever», «heals».",
  },
  {
    id: "pt", nome: "Portoghese", nativo: "Português", bandiera: "🇵🇹", locale: "pt-PT",
    densita: 0.82, voce: "pt",
    registro:
      "Português europeu: tratamento por «tu» informal, conjugação e vocabulário de Portugal " +
      "(«telemóvel», «casa de banho», gerúndio raro — usa «estou a fazer», nunca «estou fazendo»). " +
      "Preços em euros. Pagamento na entrega como prova de confiança. " +
      "Sem alegações médicas absolutas: nunca «cura», «elimina para sempre».",
  },
  {
    id: "pt-BR", nome: "Portoghese brasiliano", nativo: "Português do Brasil", bandiera: "🇧🇷", locale: "pt-BR",
    densita: 0.82, voce: "pt",
    registro:
      "Português brasileiro falado: «você», gerúndio natural («estou fazendo»), vocabulário do Brasil " +
      "(«celular», «banheiro», «legal»). Nunca construções de Portugal. Preços em reais. " +
      "Tom próximo e caloroso, frases curtas. Sem alegações médicas absolutas.",
  },
  {
    id: "fr", nome: "Francese", nativo: "Français", bandiera: "🇫🇷", locale: "fr-FR",
    densita: 0.85, voce: "fr",
    registro:
      "Français parlé, phrases courtes, tutoiement. Prix en euros. Le paiement à la livraison " +
      "est un argument de confiance. Aucune allégation médicale absolue : jamais « guérit », " +
      "« élimine définitivement ». Éviter le registre publicitaire pompeux.",
  },
  {
    id: "es", nome: "Spagnolo", nativo: "Español", bandiera: "🇪🇸", locale: "es-ES",
    densita: 0.82, voce: "es",
    registro:
      "Español hablado de España, tuteo, frases cortas. Precios en euros. El pago contra reembolso " +
      "es una palanca de confianza. Sin afirmaciones médicas absolutas: nunca «cura», «elimina para siempre».",
  },
  {
    id: "de", nome: "Tedesco", nativo: "Deutsch", bandiera: "🇩🇪", locale: "de-DE",
    densita: 0.72, voce: "de",
    registro:
      "Gesprochenes Deutsch, kurze Sätze, «du» statt «Sie» (Social-Media-Register). Preise in Euro. " +
      "Keine absoluten Gesundheitsversprechen: niemals «heilt», «beseitigt für immer». " +
      "Deutsche Wörter sind lang: lieber zwei kurze Sätze als ein Kompositum.",
  },
  {
    id: "nl", nome: "Olandese", nativo: "Nederlands", bandiera: "🇳🇱", locale: "nl-NL",
    densita: 0.8, voce: "nl",
    registro:
      "Gesproken Nederlands, korte zinnen, «je» in plaats van «u». Prijzen in euro's. " +
      "Nuchtere toon: Nederlandse kijkers haken af bij overdreven reclametaal. " +
      "Geen absolute medische claims: nooit «geneest», «verwijdert voorgoed».",
  },
];

export const LINGUA_DEFAULT = "it";

export function lingua(id: string | null | undefined): Lingua {
  return LINGUE.find((l) => l.id === id) ?? LINGUE[0];
}

export const nomeLingua = (id: string | null | undefined) => lingua(id).nome;

/**
 * Il blocco che dice al modello in che lingua scrivere.
 *
 * «Scrivi in tedesco» non basta: un'ad americana tradotta letteralmente suona
 * americana in qualunque lingua. Questa istruzione chiede di RISCRIVERE per
 * quel mercato — che è la differenza fra una traduzione e un'ad che vende.
 */
export function istruzioneLingua(id: string | null | undefined): string {
  const l = lingua(id);
  return [
    `LINGUA DI USCITA: ${l.nome} (${l.nativo}).`,
    `Tutto ciò che il pubblico legge o sente va scritto in ${l.nativo}, non tradotto: riscritto`,
    `come lo direbbe una persona di quel mercato. I riferimenti culturali, gli esempi e le`,
    `abitudini di acquisto sono quelli locali, non italiani.`,
    l.registro,
  ].join(" ");
}
