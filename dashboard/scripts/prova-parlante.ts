// Prove della presa parlata (`lib/studio/modelli-input.ts`): quale motore può
// far parlare un'immagine su una voce, e cosa gli arriva davvero. In fondo,
// Gemini Omni, che parla con la voce del suo personaggio.

import {
  MODELLO_PARLANTE, costruisciInput, durataFuoriLimiti, eParlante, inputParlante, tettoPromptParlante,
  type ModelloParlante,
} from "../lib/studio/modelli-input";
import { promptVideoDettaglio } from "../lib/studio/prompting";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

// Le righe come stanno nel catalogo (InfiniTalk: migration 0055).
const infinitalk: ModelloParlante = {
  model_id: MODELLO_PARLANTE, ref_field: "image_url", duration_min: null, duration_max: null,
  prompt_max: 2500, extra: { resolution: "720p" },
};
const infinitalkSenzaRisoluzione: ModelloParlante = { ...infinitalk, extra: {} };
const klingAvatar: ModelloParlante = {
  model_id: "kling/ai-avatar-pro", ref_field: "image_url", duration_min: null, duration_max: 300,
  prompt_max: 5000, extra: { ruolo: "parlante" },
};
const omnihuman: ModelloParlante = {
  model_id: "omnihuman-2-0", ref_field: "image_urls", duration_min: 4, duration_max: 300,
  prompt_max: 300, extra: { ruolo: "parlante", ref_lista: true, enable_watermark: false },
};
const kling3 = { model_id: "kling-3.0/video", extra: { mode: "std", sound: true, audio_field: "sound" } };
const wan = { model_id: "wan/2-6-flash-image-to-video", extra: { ruolo: "silenzioso" } };

const base = { immagine: "https://x/frame.png", audio: "https://x/voce.mp3", prompt: "regia" };

sezione("CHI PUÒ FARE LA PRESA PARLATA");
prova("InfiniTalk lo è per nome, anche senza ruolo nella riga", eParlante(infinitalk));
prova("Kling Avatar lo è perché il catalogo lo dichiara", eParlante(klingAvatar));
prova("OmniHuman lo è perché il catalogo lo dichiara", eParlante(omnihuman));
prova("Kling 3.0 (video da immagine) non lo è", !eParlante(kling3));
prova("il motore silenzioso non lo è", !eParlante(wan));
prova("una riga senza extra non lo è", !eParlante({ model_id: "veo3-fast", extra: null }));

sezione("INFINITALK: IL CORPO DI SEMPRE, BYTE PER BYTE");
// Il corpo che `generaParlante` mandava prima di questa funzione.
const prima = (img: string, aud: string, prompt: string, ris?: string, extraRis?: unknown) =>
  JSON.stringify({ image_url: img, audio_url: aud, prompt: prompt.slice(0, 5000), resolution: ris ?? (typeof extraRis === "string" ? extraRis : "720p") });
prova("con la risoluzione nella riga",
  JSON.stringify(inputParlante(infinitalk, base)) === prima(base.immagine, base.audio, base.prompt, undefined, "720p"));
prova("senza la risoluzione nella riga resta 720p",
  JSON.stringify(inputParlante(infinitalkSenzaRisoluzione, base)) === prima(base.immagine, base.audio, base.prompt));
prova("la risoluzione chiesta vince sulla riga",
  JSON.stringify(inputParlante(infinitalk, { ...base, risoluzione: "480p" })) === prima(base.immagine, base.audio, base.prompt, "480p"));
const lungo = "x".repeat(6000);
prova("il prompt si taglia a 5000 come prima, non ai 2500 della riga",
  JSON.stringify(inputParlante(infinitalk, { ...base, prompt: lungo })) === prima(base.immagine, base.audio, lungo, undefined, "720p"));
prova("campi in più nella riga di InfiniTalk non partono (prima li ignorava)",
  JSON.stringify(inputParlante({ ...infinitalk, extra: { resolution: "720p", ruolo: "parlante", altro: 1 } }, base))
    === prima(base.immagine, base.audio, base.prompt, undefined, "720p"));
prova("tetto del prompt di InfiniTalk: 5000", tettoPromptParlante(infinitalk) === 5000);

sezione("KLING AVATAR");
const k = inputParlante(klingAvatar, base);
prova("l'immagine va in image_url come stringa", k.image_url === base.immagine);
prova("l'audio va in audio_url", k.audio_url === base.audio);
prova("il prompt c'è (per Kling è obbligatorio)", k.prompt === "regia");
prova("il ruolo è metadato nostro e non parte", !("ruolo" in k));
prova("nessuna risoluzione inventata", !("resolution" in k));

sezione("OMNIHUMAN");
const o = inputParlante(omnihuman, { ...base, prompt: "y".repeat(800), risoluzione: "720p" });
prova("l'immagine va in image_urls come lista di una", Array.isArray(o.image_urls) && (o.image_urls as string[]).length === 1 && (o.image_urls as string[])[0] === base.immagine);
prova("niente image_url accanto", !("image_url" in o));
prova("il marchio spento parte (di suo è acceso)", o.enable_watermark === false);
prova("il prompt sta nei 300 caratteri del motore", String(o.prompt).length === 300);
prova("ref_lista e ruolo non partono", !("ref_lista" in o) && !("ruolo" in o));
prova("la risoluzione chiesta non vale per lui", !("resolution" in o));
prova("tetto del prompt di OmniHuman: 300", tettoPromptParlante(omnihuman) === 300);
prova("senza prompt_max il tetto è 5000", tettoPromptParlante({ model_id: "altro", prompt_max: null }) === 5000);

sezione("LA VOCE DEVE STARE NEI LIMITI DEL MOTORE, PRIMA DI PRENOTARE");
prova("InfiniTalk non ha limiti: 2 secondi vanno", durataFuoriLimiti(infinitalk, 2) === null);
prova("OmniHuman rifiuta sotto i 4 secondi", (durataFuoriLimiti(omnihuman, 2, "OmniHuman") ?? "").includes("almeno 4 s"));
prova("OmniHuman accetta 4,83 secondi", durataFuoriLimiti(omnihuman, 4.83) === null);
prova("il limite basso è incluso", durataFuoriLimiti(omnihuman, 4) === null);
prova("oltre i 300 secondi no", (durataFuoriLimiti(omnihuman, 301) ?? "").includes("fino a 300 s"));
prova("i secondi si scrivono all'italiana", (durataFuoriLimiti(omnihuman, 2.5) ?? "").includes("2,5"));

sezione("LA PRESA PARLATA NON CHIEDE LA BOCCA CHIUSA");
// Il prompt che genera-scena manda al motore parlante: la battuta non c'è
// (il labiale lo guida l'audio), ma la clip parla.
const presa = (parlaDallAudio: boolean, max?: number) => promptVideoDettaglio({
  regia: "She leans toward the camera and smiles. She nods once, then looks straight into the lens. ".repeat(max ? 6 : 1).trim(),
  speech: null, mani: "libere", stileVideo: "Natural homemade-video motion, nearly static camera.",
  selfie: true, personaggio: "The character is Giulia.", movimento: true, parlaDallAudio, max,
});
prova("con la voce vera le labbra non si sigillano", !presa(true).testo.includes("lips stay pressed"));
prova("e il prompt non dice «never lip-syncs»", !presa(true).testo.includes("never lip-syncs"));
prova("la battuta non entra nel prompt: la guida l'audio", !presa(true).testo.includes("Dialogue / audio script"));
prova("una clip senza battuta e senza voce resta muta come prima", presa(false).testo.includes("lips stay pressed"));
prova("nei 300 caratteri di OmniHuman la presa parlata ci sta", !presa(true, 300).sfora && presa(true, 300).testo.length <= 300);

sezione("GEMINI OMNI: IL VOLTO E LA VOCE NEL PERSONAGGIO");
// La riga come la scrive `motore/prepara.sql` sul brand del motore. Non è una
// presa parlata (la voce la fa lui, dal preset fissato nel personaggio):
// passa dal costruttore dell'input di tutte le clip.
const omni = {
  ref_field: "image_urls", ref_max: 1, duration_field: "duration", duration_as_text: false,
  duration_min: 3, duration_max: 15,
  extra: { resolution: "1080p", character_field: "character_ids", character_max: 2 } as Record<string, unknown>,
};
const frame = "https://x/frame.png";
const g = costruisciInput(omni, { prompt: "regia", aspectRatio: "9:16", riferimenti: [frame, "https://x/altro.png"], durata: 4.2, personaggi: ["omni_1"] });
prova("il personaggio va in character_ids", JSON.stringify(g.input.character_ids) === '["omni_1"]' && g.personaggiIgnorati === 0);
prova("il frame va in image_urls, uno solo: il resto è dichiarato", JSON.stringify(g.input.image_urls) === JSON.stringify([frame]) && g.riferimentiIgnorati === 1);
prova("la durata è un intero", g.input.duration === 4);
prova("1080p parte", g.input.resolution === "1080p");
prova("character_field e character_max sono metadati nostri e non partono", !("character_field" in g.input) && !("character_max" in g.input));
prova("sotto i 3 secondi si sale a 3", costruisciInput(omni, { prompt: "r", durata: 2 }).input.duration === 3);
prova("sopra i 15 si scende a 15", costruisciInput(omni, { prompt: "r", durata: 22 }).input.duration === 15);
const tre = costruisciInput(omni, { prompt: "r", personaggi: ["a", "", "b", "c"] });
prova("al massimo due personaggi, e il terzo è dichiarato", JSON.stringify(tre.input.character_ids) === '["a","b"]' && tre.personaggiIgnorati === 1);
prova("senza personaggi il campo non parte", !("character_ids" in costruisciInput(omni, { prompt: "r" }).input));
const senza = costruisciInput({ ...omni, extra: { resolution: "1080p" } }, { prompt: "r", personaggi: ["omni_1"] });
prova("un motore senza personaggi non li manda e lo dice", !("character_ids" in senza.input) && senza.personaggiIgnorati === 1);
prova("Omni non è una presa parlata: non segue un audio dato", !eParlante({ model_id: "google/gemini-omni-flash-1-2", extra: omni.extra }));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
