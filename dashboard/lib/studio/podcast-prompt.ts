// I prompt del podcast — PURI, provati in `scripts/prova-podcast-inquadrature.ts`.
//
// Stanno in un file a parte perche' `podcast.ts` importa Supabase e Claude, e
// una prova che deve importare `server-only` non gira. La funzione che decide
// da che parte guarda ognuno e' quella che rende montabile il
// campo/controcampo: va verificata riga per riga, come `verdict.ts`.

/**
 * La ripresa podcast — com'e' fatta un'inquadratura di questo formato.
 *
 * Scritta UNA volta e riusata da set, inquadrature e angolazioni dei luoghi:
 * un microfono da tavolo su stelo in PRIMO PIANO fra la camera e la persona,
 * leggermente decentrato cosi' il volto resta tutto visibile; la persona
 * seduta DIETRO il microfono, mezzo busto, a livello degli occhi; le mani sul
 * tavolo. E' la ripresa che il pubblico riconosce come «podcast» prima
 * ancora di sentire una parola — e senza dirla il modello mette il microfono
 * in un angolo, o a braccio dall'alto, e la scena diventa un'intervista TV.
 */
export const RIPRESA_PODCAST = {
  /** il set vuoto: cosa c'e' sul tavolo */
  set: "A wooden desk in the foreground with a large studio podcast microphone on a desk stand (not a boom arm), a chair behind the desk, a mug on the table; the seat is empty.",
  /** la persona in quella ripresa */
  persona: "Seated at the desk BEHIND a large studio podcast microphone on a desk stand that stands in the FOREGROUND between the camera and the subject, slightly off-centre so the face stays fully visible; framed from the chest up at seated eye level, hands resting on the table, talking towards the microphone.",
  /** la luce che rende credibile la ripresa */
  luce: "Soft natural window light from one side, warm and even, shallow depth of field on the background.",
} as const;

export type Protagonista = {
  ruolo: "conduce" | "ospite";
  avatarId: number | null;
  nome: string;
  /** com'è vestito e com'è fatto: entra nel prompt delle inquadrature */
  aspetto: string;
};

/**
 * Il prompt del LUOGO: uno scatto del set vuoto, senza persone.
 *
 * Senza persone di proposito — è la stanza che deve restare uguale, e una
 * foto con dentro qualcuno diventa un riferimento ambiguo: il modello copia
 * anche la persona, e le due inquadrature nascono con lo stesso volto in
 * posizioni diverse.
 */
export function promptLuogo(descrizione: string, formato: string): string {
  const d = descrizione.trim() || "a warm modern podcast studio: two chairs, a low table, two podcast microphones on desk stands, soft key light, shelves and plants in the background";
  return [
    `Photorealistic wide establishing shot of an EMPTY podcast set: ${d}.`,
    RIPRESA_PODCAST.set,
    "No people, no hands, nobody in frame — only the room, the desk and the equipment.",
    "Consistent lighting that a two-camera interview would use: soft key from camera left, gentle fill, practical lamps visible in the background.",
    "Natural colours, shallow depth of field on the background, no text, no logos, no watermarks.",
    formato === "9:16" ? "Vertical framing, composed so that a seated person would fit on the right third." : "",
  ].filter(Boolean).join(" ");
}

/**
 * Il prompt di una INQUADRATURA: la persona seduta in QUEL luogo.
 *
 * È il fotogramma da cui parte ogni clip di quel parlante, quindi descrive
 * una posa neutra e stabile — chi parla si muove nella clip, non nel frame.
 *
 * ── La regola dei 180 gradi, scritta nel prompt ───────────────────────────
 *
 * Due camere di un'intervista stanno ai due lati di un asse immaginario che
 * passa fra le persone. Se il modello non lo sa, disegna tutte e due le
 * inquadrature dallo stesso lato: i due si guardano nella stessa direzione,
 * il set è orientato uguale, e montate una dopo l'altra sembrano due persone
 * che parlano al muro invece che fra loro. È successo davvero, ed è il
 * motivo per cui questa funzione è deterministica per ruolo:
 *
 *   - l'OSPITE guarda a SINISTRA del frame, sta sul terzo di destra, e la
 *     stanza è quella del set così com'è;
 *   - il CONDUTTORE guarda a DESTRA del frame, sta sul terzo di sinistra, e
 *     la stanza è la stessa vista dall'altro lato — cioè specchiata: la
 *     libreria che stava a destra ora sta a sinistra.
 *
 * Non è una preferenza: è ciò che rende montabile il campo/controcampo.
 */
export const LATI = {
  ospite: {
    guarda: "LEFT", terzo: "right", specchio: false,
    frase: "looking towards the LEFT edge of the frame, where the other person sits off-camera; the subject occupies the RIGHT third of the frame",
    stanza: "The room is exactly as in the empty set reference, same orientation: what is on the left of the set stays on the left.",
  },
  conduce: {
    guarda: "RIGHT", terzo: "left", specchio: true,
    frase: "looking towards the RIGHT edge of the frame, where the other person sits off-camera; the subject occupies the LEFT third of the frame",
    stanza: "This is the REVERSE angle of the same room: the set reference is seen from the opposite side, so its layout appears MIRRORED — what is on the left of the set reference now appears on the right, and vice versa. Same walls, same furniture, same lamps, same light.",
  },
} as const;

export function promptInquadratura(p: Protagonista, luogo: string, formato: string): string {
  const lato = LATI[p.ruolo];
  const chi = p.ruolo === "conduce"
    ? "the HOST, seated in the interviewer chair, body angled towards the guest, listening posture"
    : "the GUEST, seated in the guest chair, body angled towards the host, speaking posture";
  return [
    `Photorealistic medium close-up of ${chi} in this exact room: ${luogo.trim() || "the podcast set"}.`,
    p.aspetto.trim() ? `Wardrobe and look, to be kept identical in every shot: ${p.aspetto.trim()}.` : "",
    RIPRESA_PODCAST.persona,
    RIPRESA_PODCAST.luce,
    `Eyeline and position (180-degree rule, do not break it): ${lato.frase}.`,
    lato.stanza,
    "Same lighting as the empty set reference: this is one of the two cameras of the same interview, not another room.",
    "Neutral expression, mouth closed.",
    "No text, no captions, no logos, no watermarks.",
    formato === "9:16" ? "Vertical 9:16 framing." : formato === "1:1" ? "Square framing." : "Horizontal framing.",
  ].filter(Boolean).join(" ");
}

