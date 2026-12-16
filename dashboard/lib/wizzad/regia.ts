// La regia di «Persona che parla», scritta dalle scelte della guida.
//
// Puro: nessuna chiamata, nessun costo. Le ad nuove nascevano senza regia e la
// ripresa partiva senza sapere dove, con che vestito, con che inquadratura:
// la regia si scriveva a mano prima di ogni clip. Qui le tre scelte che
// l'app offre (luogo, vestito, inquadratura) diventano la regia in inglese
// che il motore video legge; la battuta resta del copy e non si tocca.

const LUOGO: Record<string, string> = {
  "Ufficio, scrivania": "in a tidy modern office, sitting at a desk, a laptop and a window softly blurred behind them",
  "Ufficio, lavagna": "in a modern office, standing in front of a whiteboard, soft daylight from a window",
  "Casa, cucina": "in a bright home kitchen, relaxed, natural daylight from a window",
};
const VESTITO: Record<string, string> = {
  "Camicia scura": "a dark button-up shirt",
  "Polo blu": "a blue polo shirt",
  "Felpa grigia": "a grey crewneck sweatshirt",
};
const INQUADRATURA: Record<string, string> = {
  "Mezzo busto": "Vertical 9:16, medium shot from the chest up, camera at eye level",
  "Primo piano": "Vertical 9:16, close-up on the face and shoulders, camera at eye level",
};

/** La regia della ripresa unica. Una scelta sconosciuta o mancante si salta: meglio meno che inventata. */
export function regiaPersona(scelte: Record<string, string> | null | undefined): string {
  const s = scelte ?? {};
  const inq = INQUADRATURA[s.inquadratura ?? ""] ?? INQUADRATURA["Mezzo busto"];
  const luogo = LUOGO[s.luogo ?? ""];
  const vestito = VESTITO[s.vestito ?? ""];
  return [
    `${inq}, a single person speaking straight into the lens, like a real person talking to a friend.`,
    luogo ? `Setting: ${luogo}.` : "",
    vestito ? `They wear ${vestito}.` : "",
    "Natural expressive face, small natural hand gestures, a calm confident delivery. Real skin, natural light, no cinematic grading.",
  ].filter(Boolean).join(" ");
}
