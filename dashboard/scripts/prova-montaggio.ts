// Le prove del montaggio: normalizzazione e durate.
// `npx tsx scripts/prova-montaggio.ts` dalla cartella dashboard.
import { normalizzaMontaggio, durataSegmento, montaggioDaScene, montaggioPerRender, intervalliParlato, stringiSulParlato,
  diagnosiMontaggio, riportaDentro, CLIP_LUNGA_S, type ScenaPerMontaggio, type Montaggio, stileSfondo, coloreValido, SFONDO_DEFAULT, type Overlay, riportaSfondi, riportaSegmenti, coperturePossibili, dividiSegmento, type Segmento,
  sottotitoliDaParole, rigaAl, alternaZoom, nativoMuto, sorgenteVoce, voceDa, ZOOM_MAX } from "../lib/studio/montaggio";

let ko = 0;
const ok = (c: boolean, m: string) => { if (!c) { ko++; console.log("KO:", m); } };

const scene: ScenaPerMontaggio[] = [
  { id: 1, idx: 1, beat: "hook", speech: "Prima battuta.", duration_s: 8, video_url: "v1", start_image_url: "f1", audio_url: null },
  { id: 2, idx: 2, beat: null, speech: "Seconda.", duration_s: 5, video_url: null, start_image_url: "f2", audio_url: null },
  { id: 3, idx: 3, beat: null, speech: "", duration_s: 6, video_url: null, start_image_url: null, audio_url: null },
];

// Il default: solo le scene con contenuto, in ordine.
const base = montaggioDaScene(scene);
ok(base.segmenti.length === 2, `default: ${base.segmenti.length} segmenti, attesi 2 (la vuota resta fuori)`);

// Un taglio dentro la clip: la durata è a−da.
ok(Math.abs(durataSegmento({ tipo: "scena", scena_id: 1, da: 2, a: 5.5 }, scene[0]) - 3.5) < 0.01, "trim 2→5.5 = 3.5s");
// Senza fine il taglio arriva in fondo.
ok(Math.abs(durataSegmento({ tipo: "scena", scena_id: 1, da: 3 }, scene[0]) - 5) < 0.01, "trim 3→fine = 5s");

// La normalizzazione riporta i tagli dentro la clip e scarta le scene morte.
const { montaggio: m1, scartati } = normalizzaMontaggio({
  versione: 1,
  segmenti: [
    { tipo: "scena", scena_id: 1, da: -3, a: 99 },       // fuori dai bordi
    { tipo: "scena", scena_id: 777 },                     // scena eliminata
    { tipo: "testo", testo: "  ", durata: 3 },            // card vuota
    { tipo: "testo", testo: "Tre numeri", durata: 99 },   // durata assurda
  ],
  overlay: [
    { testo: "OK", da: 5, a: 2, pos: "basso" },           // a < da
    { testo: "", da: 0, a: 3, pos: "basso" },              // vuota
  ],
  sottotitoli: true,
}, scene);
ok(m1.segmenti.length === 2, `normalizza: ${m1.segmenti.length} segmenti, attesi 2`);
const s0 = m1.segmenti[0];
ok(s0.tipo === "scena" && (s0.da ?? 0) === 0 && s0.a == null, "i bordi fuori scala spariscono (=clip intera)");
const s1 = m1.segmenti[1];
ok(s1.tipo === "testo" && s1.durata === 30, `card: durata riportata al tetto (${s1.tipo === "testo" ? s1.durata : "?"})`);
ok(scartati.length === 3, `scartati: ${scartati.length}, attesi 3 (${scartati.join("; ")})`);
ok(m1.overlay.length === 1 && m1.overlay[0].a > m1.overlay[0].da, "overlay: la vuota via, i tempi ordinati");

// Un montaggio vuoto non produce un video vuoto: riparte dalle scene.
const { montaggio: m2 } = normalizzaMontaggio({ versione: 1, segmenti: [], overlay: [], sottotitoli: true }, scene);
ok(m2.segmenti.length === 2, "montaggio vuoto → si riparte da tutte le scene");

// ── Musica e stacchi ──────────────────────────────────────────────────────
const { montaggio: m3, scartati: sc3 } = normalizzaMontaggio({
  versione: 1,
  segmenti: [
    { tipo: "scena", scena_id: 1, stacco: "morbido" },
    { tipo: "scena", scena_id: 2, stacco: "urlato" }, // valore ignoto → netto
  ],
  overlay: [], sottotitoli: true,
  musica: { url: "https://esempio.it/t.mp3", volume: 3, sotto_parlato: 0.9 },
}, scene);
const t0 = m3.segmenti[0];
ok(t0.tipo === "scena" && t0.stacco === "morbido", "lo stacco morbido sopravvive alla normalizzazione");
const t1 = m3.segmenti[1];
ok(t1.tipo === "scena" && t1.stacco === undefined, "uno stacco ignoto torna netto (assente)");
ok(m3.musica?.volume === 1, `volume musica riportato a 1 (${m3.musica?.volume})`);
ok((m3.musica?.sotto_parlato ?? 9) <= (m3.musica?.volume ?? 0), "il sotto-parlato non supera mai il volume: un ducking che alza è un refuso");

const { montaggio: m4, scartati: sc4 } = normalizzaMontaggio({
  versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [], sottotitoli: true,
  musica: { url: "javascript:alert(1)", volume: 0.2, sotto_parlato: 0.1 },
}, scene);
ok(m4.musica === null && sc4.some((s) => s.includes("musica")), "una musica senza URL http si scarta e si dichiara");
ok(sc3.length === 0, `stacchi/musica validi non producono scarti (${sc3.join("; ")})`);

// Gli intervalli di parlato: solo le scene NON mute con una battuta.
const iv = intervalliParlato([
  { tipo: "scena", scena_id: 1 },                    // parla (8s)
  { tipo: "testo", testo: "card", durata: 3 },        // non parla
  { tipo: "scena", scena_id: 2, muta: true },         // muta: non parla
  { tipo: "scena", scena_id: 2 },                     // parla (5s)
], scene);
ok(iv.length === 2, `intervalli di parlato: ${iv.length}, attesi 2`);
ok(Math.abs(iv[0].da - 0) < 0.01 && Math.abs(iv[0].a - 8) < 0.01, "il primo intervallo copre la prima clip");
ok(Math.abs(iv[1].da - 16) < 0.01, `il secondo parte dopo card e muta (${iv[1].da})`);

// ── Stringi sul parlato ───────────────────────────────────────────────────
// Scena 1: 8s di clip, "Prima battuta." = 2 parole → parlato stimato 0.77s.
const daStringere = {
  versione: 1 as const,
  segmenti: [
    { tipo: "scena" as const, scena_id: 1 },                    // 8s, da stringere
    { tipo: "scena" as const, scena_id: 1, muta: true },        // muta: non si tocca
    { tipo: "testo" as const, testo: "card", durata: 4 },        // card: non si tocca
  ],
  overlay: [], sottotitoli: true,
};
const st = stringiSulParlato(daStringere, scene);
const sg0 = st.montaggio.segmenti[0];
ok(st.strette === 1 && st.su_stima === 1, `stringe solo la parlata (${st.strette} strette, ${st.su_stima} su stima)`);
ok(sg0.tipo === "scena" && sg0.a != null && Math.abs(sg0.a - (2 / 2.6 + 0.4)) < 0.02,
  `la fine è parlato+margine (${sg0.tipo === "scena" ? sg0.a : "?"})`);
const sg1 = st.montaggio.segmenti[1];
ok(sg1.tipo === "scena" && sg1.a == null, "la muta resta intera");

// Con i tempi VERI della voce unica vincono quelli, non la stima.
const sceneVo: ScenaPerMontaggio[] = [{ ...scene[0], vo_start: 0, vo_end: 3.1 }];
const stVo = stringiSulParlato({ versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [], sottotitoli: true }, sceneVo);
const sgv = stVo.montaggio.segmenti[0];
ok(stVo.su_stima === 0 && sgv.tipo === "scena" && Math.abs((sgv.a ?? 0) - 3.5) < 0.02,
  `coi tempi veri: fine a 3.5 (${sgv.tipo === "scena" ? sgv.a : "?"}), zero stime`);

// Non allunga MAI: un taglio umano più corto del parlato resta suo.
const stCorto = stringiSulParlato({ versione: 1, segmenti: [{ tipo: "scena", scena_id: 1, a: 0.5 }], overlay: [], sottotitoli: true }, scene);
const sgc = stCorto.montaggio.segmenti[0];
ok(stCorto.strette === 0 && sgc.tipo === "scena" && sgc.a === 0.5, "un taglio più corto del parlato non si allunga");

// ── Lo stile dei sottotitoli ──────────────────────────────────────────────
const { montaggio: m5 } = normalizzaMontaggio({
  versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [], sottotitoli: true,
  sottotitoli_stile: { x: 150, y: -10, size: 9, font: "Comic Sans MS" },
}, scene);
ok(m5.sottotitoli_stile?.x === 98 && m5.sottotitoli_stile?.y === 2, "posizioni riportate dentro lo schermo (2–98)");
ok(m5.sottotitoli_stile?.size === 2, `scala riportata al tetto (${m5.sottotitoli_stile?.size})`);
ok(m5.sottotitoli_stile?.font === "Inter", "un font fuori lista torna al primo: un font che il render non ha è un render diverso dall'anteprima");
const { montaggio: m6 } = normalizzaMontaggio({
  versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [], sottotitoli: true,
}, scene);
ok(m6.sottotitoli_stile === null, "senza stile resta il classico (null), non un default inventato");

// ── Le scritte con posizione e scala libere ───────────────────────────────
const { montaggio: m7 } = normalizzaMontaggio({
  versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], sottotitoli: true,
  overlay: [
    { testo: "Fuori scala", da: 0, a: 2, pos: "alto", x: 150, y: -10, size: 9 },
    { testo: "Solo x", da: 0, a: 2, pos: "alto", x: 40 },          // coppia incompleta
    { testo: "Classica", da: 0, a: 2, pos: "basso" },               // senza estensioni
  ],
}, scene);
const o0 = m7.overlay[0];
ok(o0.x === 98 && o0.y === 2, `posizione della scritta riportata dentro lo schermo (${o0.x},${o0.y})`);
ok(o0.size === 2.5, `scala della scritta riportata al tetto (${o0.size})`);
const o1 = m7.overlay[1];
ok(o1.x === undefined && o1.y === undefined, "una coppia incompleta (solo x) si ignora: mezza posizione è la posizione sbagliata");
const o2 = m7.overlay[2];
ok(o2.x === undefined && o2.size === undefined, "una scritta classica resta classica: niente campi inventati");


// ─────────────────────────────────────────────────────────────
// LA DIAGNOSI: cosa è sbagliato per un'AD, non per il render
// ─────────────────────────────────────────────────────────────

{
  const sc: ScenaPerMontaggio[] = [
    { id: 1, idx: 1, beat: null, speech: "Ho provato tre bite.", duration_s: 6, video_url: "https://v/1.mp4", start_image_url: null, audio_url: null },
    { id: 2, idx: 2, beat: null, speech: "Nessuno funzionava.", duration_s: 6, video_url: "https://v/2.mp4", start_image_url: null, audio_url: null },
  ];
  const base: Montaggio = { versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }, { tipo: "scena", scena_id: 2 }], overlay: [], sottotitoli: true };

  const sano = diagnosiMontaggio(base, sc);
  ok(sano.rilievi.length === 0, "un montaggio sano non produce rumore");
  ok(sano.durata === 12, "e la durata è la somma dei segmenti");

  // Il difetto più silenzioso: una scritta oltre la fine del video. Non rompe
  // il render, non cambia aspetto nell'editor, e semplicemente non si vede.
  const fuori = diagnosiMontaggio({ ...base, overlay: [{ testo: "Sconto oggi", da: 20, a: 24, pos: "basso" }] }, sc);
  ok(fuori.rilievi.some((r) => r.gravita === "blocca" && /non si vedrà mai/.test(r.cosa)), "la scritta che comincia dopo la fine BLOCCA");

  const tagliata = diagnosiMontaggio({ ...base, overlay: [{ testo: "Sconto", da: 10, a: 18, pos: "basso" }] }, sc);
  ok(tagliata.rilievi.some((r) => r.gravita === "verifica" && /tagliata/.test(r.cosa)) &&
    !tagliata.rilievi.some((r) => r.gravita === "blocca"), "la scritta che sfora solo in coda è da verificare, non blocca");

  ok(diagnosiMontaggio({ ...base, segmenti: [{ tipo: "scena", scena_id: 1, muta: true }, base.segmenti[1]] }, sc)
      .rilievi.some((r) => /primi due secondi/.test(r.cosa)), "l'apertura muta viene segnalata");

  ok(diagnosiMontaggio({ ...base, sottotitoli: false }, sc).rilievi.some((r) => /senza audio/.test(r.cosa)), "i sottotitoli spenti su un'ad parlata vengono segnalati");
  ok(!diagnosiMontaggio(
      { ...base, sottotitoli: false, segmenti: base.segmenti.map((x) => ({ ...x, muta: true } as typeof x)) }, sc,
    ).rilievi.some((r) => /senza audio/.test(r.cosa)), "ma NON su un'ad tutta muta: lì non c'è niente da sottotitolare");

  const lunga: ScenaPerMontaggio[] = [{ ...sc[0], duration_s: 20 }];
  ok(diagnosiMontaggio({ ...base, segmenti: [{ tipo: "scena", scena_id: 1 }] }, lunga)
      .rilievi.some((r) => new RegExp(String(CLIP_LUNGA_S)).test(r.cosa)), "una clip che dura più di CLIP_LUNGA_S viene segnalata");

  const infinita = diagnosiMontaggio(
    { ...base, segmenti: Array.from({ length: 20 }, () => ({ tipo: "scena" as const, scena_id: 1 })) }, sc);
  ok(infinita.rilievi.some((r) => /ad da feed/.test(r.cosa)), "oltre l'ultima durata tipica si dichiara che non è più un'ad da feed");

  ok(diagnosiMontaggio({ ...base, segmenti: [] }, sc).rilievi.length === 1, "un montaggio vuoto blocca e si ferma lì");

  ok(diagnosiMontaggio({ ...base, sottotitoli: false, overlay: [{ testo: "X", da: 99, a: 102, pos: "basso" }] }, sc)
      .rilievi[0].gravita === "blocca", "chi blocca viene prima di chi va verificato");
}


// Un rilievo deve portare DOVE si risolve: senza il bersaglio, chi legge deve
// ricercarsi a mano quale scritta o quale scena. Ed è anche l'unico rimedio
// che l'editor offre con un clic — perché «fuori tempo» non è una scelta di
// chi monta, è l'effetto di un taglio fatto altrove.
{
  const sc: ScenaPerMontaggio[] = [
    { id: 1, idx: 1, beat: null, speech: "Uno.", duration_s: 6, video_url: "https://v/1.mp4", start_image_url: null, audio_url: null },
  ];
  const m: Montaggio = { versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [{ testo: "X", da: 20, a: 24, pos: "basso" }], sottotitoli: true };
  const d = diagnosiMontaggio(m, sc);
  const r = d.rilievi.find((x) => x.su === "scritta");
  ok(r?.dove === 0, "il rilievo punta all'indice della scritta");

  const dentro = riportaDentro(m.overlay[0], d.durata);
  ok(dentro.a <= d.durata + 0.001, `riportata dentro: finisce a ${dentro.a} su ${d.durata}`);
  ok(Math.abs((dentro.a - dentro.da) - 4) < 0.001, "e la durata di 4s si conserva, perché ci sta");

  // Quando NON ci sta, si accorcia invece di uscire dall'inizio: una scritta
  // che comincia a -3 secondi è peggio di una scritta più corta.
  const stretta = riportaDentro({ testo: "X", da: 20, a: 40, pos: "basso" }, 6);
  ok(stretta.da >= 0 && stretta.a <= 6, `si accorcia invece di sforare: ${stretta.da}–${stretta.a}`);
}

// ── Le clip pagate e lasciate fuori ───────────────────────────────────────
//
// Sono soldi già spesi che non finiscono nell'ad. A volte è una scelta; quasi
// sempre è una scena tolta per provare e mai rimessa, e si scopre guardando
// l'MP4 e chiedendosi dove sia finita.
{
  const scene3 = [
    { id: 1, idx: 1, beat: null, speech: "uno", duration_s: 4, video_url: "a.mp4", start_image_url: null, audio_url: null },
    { id: 2, idx: 2, beat: null, speech: "due", duration_s: 4, video_url: "b.mp4", start_image_url: null, audio_url: null },
    { id: 3, idx: 3, beat: null, speech: "tre", duration_s: 4, video_url: null, start_image_url: "c.jpg", audio_url: null },
  ] as ScenaPerMontaggio[];
  const solo1: Montaggio = { versione: 1, segmenti: [{ tipo: "scena", scena_id: 1 }], overlay: [], sottotitoli: true, musica: null };
  const d = diagnosiMontaggio(solo1, scene3);
  ok(d.rilievi.some((r) => r.cosa.includes("già pagata") || r.cosa.includes("già pagate")),
    "una clip generata e lasciata fuori viene dichiarata");
  ok(!d.rilievi.some((r) => r.cosa.includes("La scena 3 ha la clip")),
    "una scena SENZA clip fuori scaletta non è un rilievo: non è stata pagata");

  const tutte: Montaggio = { ...solo1, segmenti: scene3.map((s) => ({ tipo: "scena" as const, scena_id: s.id })) };
  ok(!diagnosiMontaggio(tutte, scene3).rilievi.some((r) => r.cosa.includes("già pagat")),
    "con tutte in scaletta non si dice niente");
}


// ── Lo sfondo di una scritta ──────────────────────────────────────────────
//
// Non è una decorazione: serve a COPRIRE un testo già inciso nel video.
// Da qui le due regole che le prove tengono ferme — la misura non dipende
// dal testo nuovo, e sotto l'opacità piena non copre.

const scritta = (x: Partial<Overlay>): Overlay =>
  ({ testo: "ciao", da: 0, a: 3, pos: "basso", ...x });

ok(stileSfondo(scritta({})) === null, "senza sfondo non c'è niente da disegnare");
ok(stileSfondo(scritta({ sfondo: "nessuno" })) === null, "«nessuno» vale come assente");

const riq = stileSfondo(scritta({ sfondo: "riquadro" }))!;
ok(riq.sfondo === "rgba(0, 0, 0, 1)" && riq.raggio === SFONDO_DEFAULT.raggio,
   "il riquadro prende i default del catalogo");
ok(riq.padX === `${SFONDO_DEFAULT.padX}em`,
   "il margine orizzontale è una manopola, non la larghezza del testo");

const bandaSf = stileSfondo(scritta({ sfondo: "banda" }))!;
ok(bandaSf.banda === true && bandaSf.padX === "0" && bandaSf.raggio === 0,
   "la banda va a tutta larghezza e non ha angoli");

ok(stileSfondo(scritta({ sfondo: "riquadro", sfondoOpacita: 0.5 }))!.sfondo === "rgba(0, 0, 0, 0.5)",
   "l'opacità finisce nel colore composito");
const rosso = stileSfondo(scritta({ sfondo: "banda", sfondoColore: "#ff0000", colore: "#000000" }))!;
ok(rosso.sfondo === "rgba(255, 0, 0, 1)" && rosso.colore === "#000000",
   "colore dello sfondo e colore del testo sono due cose diverse");
ok(stileSfondo(scritta({ sfondo: "riquadro", sfondoColore: "#f00" }))!.sfondo === "rgba(255, 0, 0, 1)",
   "un esadecimale corto si legge lo stesso");

// Quello che arriva dal browser si serra: un'opacità a 3 o un margine a 900
// non devono raggiungere il render.
const sporco = normalizzaMontaggio({
  segmenti: [{ tipo: "testo", testo: "x", durata: 2 }],
  overlay: [{ testo: "t", da: 0, a: 2, pos: "basso",
    sfondo: "banda", sfondoOpacita: 3, padX: 900, padY: -4, raggio: 999,
    sfondoColore: "url(http://cattivo)", colore: "#fff" }],
}, []).montaggio.overlay[0];
ok(sporco.sfondoOpacita === 1, "un'opacità fuori scala si serra a 1");
ok(sporco.padX === 50,         "un margine di 900 si serra a 50");
ok(sporco.padY === 0,          "un margine negativo si serra a 0");
ok(sporco.raggio === 60,       "un raggio di 999 si serra a 60");
ok(sporco.sfondoColore === undefined, "un colore che non è un colore viene scartato");
ok(sporco.colore === "#fff",   "un colore vero passa");
ok(normalizzaMontaggio({ segmenti: [{ tipo: "testo", testo: "x", durata: 2 }],
     overlay: [{ testo: "t", da: 0, a: 2, pos: "basso", sfondo: "arcobaleno" }] }, [])
     .montaggio.overlay[0].sfondo === undefined, "un tipo di sfondo inventato viene scartato");
ok(coloreValido("#1a2b3c"),      "un colore vero è riconosciuto");
ok(!coloreValido("rgba(0,0,0,1)"), "una stringa qualunque no");
ok(!coloreValido(255),           "e nemmeno un numero");

// ── Gli sfondi sopravvivono al montatore AI ──────────────────────────────
//
// Il modello non sa che gli sfondi esistono, e non deve: uno sfondo copre un
// testo inciso nel video, e quel video il modello non lo vede. Senza questo
// passaggio, chiedere un montaggio all'AI cancellava ogni copertura — e la si
// riscopriva guardando il render, col testo di sotto tornato fuori.

const conSfondo: Overlay = { testo: "Ciao", da: 0, a: 2, pos: "basso",
  sfondo: "banda", sfondoColore: "#112233", sfondoOpacita: 0.8, padY: 7, colore: "#eeeeee" };
const nudo: Overlay = { testo: "Ciao", da: 1, a: 4, pos: "alto" };

const tornato = riportaSfondi([nudo], [conSfondo])[0];
ok(tornato.sfondo === "banda", "lo sfondo torna sulla proposta");
ok(tornato.sfondoColore === "#112233" && tornato.padY === 7 && tornato.colore === "#eeeeee",
   "tornano anche colore, margine e colore del testo");
ok(tornato.da === 1 && tornato.pos === "alto",
   "ma i tempi e la posizione restano quelli della proposta: e' il montatore che decide");

ok(riportaSfondi([{ ...nudo, testo: "  CIAO  " }], [conSfondo])[0].sfondo === "banda",
   "l'aggancio ignora maiuscole e spazi");
ok(riportaSfondi([{ ...nudo, testo: "Altro" }], [conSfondo])[0].sfondo === undefined,
   "una scritta diversa non eredita niente");
ok(riportaSfondi([{ ...nudo, sfondo: "riquadro" }], [conSfondo])[0].sfondo === "riquadro",
   "quello che la proposta dichiara vince");
ok(riportaSfondi([nudo], [])[0].sfondo === undefined,
   "senza sfondi di prima non cambia niente");
ok(riportaSfondi([nudo], [{ ...conSfondo, sfondo: "nessuno" }])[0].sfondo === undefined,
   "«nessuno» non e' uno sfondo da riportare");

// L'aggancio e' sul TESTO e non sull'indice: il montatore riordina, e un
// indice riporterebbe lo sfondo sulla scritta sbagliata.
const riordinato = riportaSfondi(
  [{ testo: "Due", da: 0, a: 2, pos: "basso" }, { testo: "Uno", da: 2, a: 4, pos: "basso" }],
  [{ testo: "Uno", da: 0, a: 2, pos: "basso", sfondo: "banda" }],
);
ok(riordinato[0].sfondo === undefined && riordinato[1].sfondo === "banda",
   "riordinando, lo sfondo segue la scritta e non la posizione");

// ── La copertura: l'inserto che copre la spina senza toccarne l'audio ─────
//
// È il pezzo che rende montabile un long form: si vede l'inserto, si continua
// a sentire la voce sotto. Tutto quello che si può sbagliare qui produce un
// render che FUNZIONA e mostra la cosa sbagliata, quindi si controlla al
// momento della normalizzazione.
{
  const conCop = (cop: unknown) => normalizzaMontaggio(
    { versione: 1, segmenti: [{ tipo: "scena", scena_id: 1, copertura: cop }], overlay: [], sottotitoli: true },
    scene,
  );

  const buona = conCop({ scena_id: 2, da: 1, dura: 3 });
  const seg0 = buona.montaggio.segmenti[0];
  ok(seg0.tipo === "scena" && seg0.copertura?.scena_id === 2 && seg0.copertura?.da === 1 && seg0.copertura?.dura === 3,
     "una copertura valida resta com'e'");

  const fantasma = conCop({ scena_id: 999 });
  const segF = fantasma.montaggio.segmenti[0];
  ok(segF.tipo === "scena" && !segF.copertura,
     "una copertura su una scena che non esiste si scarta");
  ok(fantasma.scartati.some((x) => /copertura/.test(x)), "…e lo dichiara invece di tacere");

  const seStessa = conCop({ scena_id: 1 });
  const segS = seStessa.montaggio.segmenti[0];
  ok(segS.tipo === "scena" && !segS.copertura && seStessa.scartati.some((x) => /stessa/.test(x)),
     "una scena non copre se stessa");

  // Il pezzo dura 8s (scena 1 intera) e la clip che copre ne ha 5: non puo'
  // coprire 60 secondi solo perche' qualcuno lo ha scritto nel documento.
  const troppo = conCop({ scena_id: 2, dura: 60 });
  const segT = troppo.montaggio.segmenti[0];
  const c = segT.tipo === "scena" ? segT.copertura : null;
  ok(!!c && (c.dura ?? 0) <= 5.01, `la durata della copertura si riporta dentro: ${c?.dura}`);

  // La copertura non cambia quanto dura il pezzo: la voce sotto non si tocca.
  ok(Math.abs(durataSegmento(buona.montaggio.segmenti[0], scene[0]) - 8) < 0.01,
     "coprire non accorcia il segmento");
}

// ── Gli inserti nel montaggio di partenza ────────────────────────────────
{
  const conFigli: ScenaPerMontaggio[] = [
    { id: 10, idx: 1, beat: "hook", speech: "Ti svegli col mal di testa.", duration_s: 6, video_url: "v10", start_image_url: null, audio_url: null },
    { id: 11, idx: 2, beat: "meccanismo", speech: "Il bite distribuisce la forza.", duration_s: 8, video_url: "v11", start_image_url: null, audio_url: null },
    { id: 12, idx: 2, beat: null, speech: "", duration_s: 5, video_url: "b12", start_image_url: null, audio_url: null, parent_scene_id: 11 },
    { id: 13, idx: 2, beat: null, speech: "", duration_s: 5, video_url: "b13", start_image_url: null, audio_url: null, parent_scene_id: 11 },
    { id: 14, idx: 3, beat: null, speech: "", duration_s: 5, video_url: "v14", start_image_url: null, audio_url: null },
    { id: 15, idx: 3, beat: null, speech: "", duration_s: 5, video_url: "b15", start_image_url: null, audio_url: null, parent_scene_id: 14 },
    { id: 16, idx: 3, beat: null, speech: "", duration_s: 5, video_url: null, start_image_url: null, audio_url: null, parent_scene_id: 14 },
    { id: 17, idx: 4, beat: null, speech: "", duration_s: 4, video_url: "b17", start_image_url: null, audio_url: null, parent_scene_id: 999 },
  ];
  const m = montaggioDaScene(conFigli);
  const ids = m.segmenti.map((s) => s.tipo === "scena" ? s.scena_id : 0);
  ok(!ids.includes(12) && !ids.includes(13), "un inserto di una battuta parlata non entra in fila");
  const sul11 = m.segmenti.find((s) => s.tipo === "scena" && s.scena_id === 11);
  ok(sul11?.tipo === "scena" && sul11.copertura?.scena_id === 12 && sul11.copertura.dura === 5,
     "l'inserto copre la sua battuta per la durata dell'inserto (poi torna il volto)");
  ok(ids.join() === "10,11,14,15,17", `sotto una madre muta l'inserto va in fila, senza materiale non entra, l'orfano resta: ${ids.join()}`);
  const s15 = m.segmenti.find((s) => s.tipo === "scena" && s.scena_id === 15);
  ok(s15?.tipo === "scena" && s15.muta === true, "un inserto in fila va muto");
  const durata = m.segmenti.reduce((t, s) => t + durataSegmento(s, conFigli.find((x) => s.tipo === "scena" && x.id === s.scena_id) ?? null), 0);
  ok(Math.abs(durata - (6 + 8 + 5 + 5 + 4)) < 0.01, `coprire non allunga l'ad: ${durata}s`);
  ok(coperturePossibili(conFigli, 11)[0].id === 12, "fra le coperture possibili vengono prima gli inserti di quella battuta");
  ok(!coperturePossibili(conFigli, 11).some((s) => s.id === 11 || s.id === 16), "mai sé stessa, mai una scena senza materiale");
}

// ── Il montatore AI non perde i pezzi già stretti ────────────────────────
{
  const prima: Segmento[] = [
    { tipo: "scena", scena_id: 1, da: 0.4, a: 3.1, parlato: "Prima metà" },
    { tipo: "scena", scena_id: 1, da: 3.9, a: 7.2, parlato: "seconda metà.", stacco: "morbido" },
    { tipo: "scena", scena_id: 2, copertura: { scena_id: 1, dura: 2 } },
  ];
  const proposta: Segmento[] = [
    { tipo: "scena", scena_id: 2 },
    { tipo: "scena", scena_id: 1, da: 3.9, a: 7.2 },
    { tipo: "scena", scena_id: 1, da: 0.4, a: 7.2 },
  ];
  const r = riportaSegmenti(proposta, prima);
  ok(r[0].tipo === "scena" && r[0].copertura?.scena_id === 1, "la copertura torna sul pezzo che il modello ha solo spostato");
  ok(r[1].tipo === "scena" && r[1].parlato === "seconda metà." && r[1].stacco === "morbido", "il frammento spostato riprende il suo parlato e il suo stacco");
  const rz = riportaSegmenti([{ tipo: "scena", scena_id: 1, da: 3.9, a: 7.2 }], [{ tipo: "scena", scena_id: 1, da: 3.9, a: 7.2, zoom: 1.12 }]);
  ok(rz[0].tipo === "scena" && rz[0].zoom === 1.12, "anche l'avvicinamento torna sul pezzo che il modello ha solo spostato");
  ok(r[2].tipo === "scena" && r[2].parlato === "Prima metà seconda metà.", "un pezzo che ne unisce due unisce anche il loro parlato");
  const intera = riportaSegmenti([{ tipo: "scena", scena_id: 2, da: 1 }], [{ tipo: "scena", scena_id: 2 }]);
  ok(intera[0].tipo === "scena" && !intera[0].parlato, "se prima la scena era intera non si inventa un parlato");
  ok(riportaSegmenti([{ tipo: "testo", testo: "x", durata: 2 }], prima)[0].tipo === "testo", "le card passano come sono");
}

// ── Taglia qui: due metà, non due copie ──────────────────────────────────
{
  const sc: ScenaPerMontaggio = { id: 1, idx: 1, beat: null, speech: "uno due tre quattro cinque sei sette otto", duration_s: 8, video_url: "v", start_image_url: null, audio_url: null };
  const [a, b] = dividiSegmento({ tipo: "scena", scena_id: 1, copertura: { scena_id: 2, dura: 6 }, stacco: "morbido" }, 2, sc);
  ok(a.a === 2 && b.da === 2, "il taglio cade dove è il cursore");
  ok(a.parlato === "uno due" && b.parlato === "tre quattro cinque sei sette otto", `le parole si dividono in proporzione: «${a.parlato}» / «${b.parlato}»`);
  ok(a.copertura?.dura === 2 && b.copertura?.da === 2 && b.copertura?.dura === 4, "la copertura continua sulla seconda metà dal punto giusto");
  ok(a.stacco === "morbido" && !b.stacco, "lo stacco morbido resta all'ingresso");
  const [c, d] = dividiSegmento({ tipo: "scena", scena_id: 1, copertura: { scena_id: 2, dura: 1.5 } }, 4, sc);
  ok(c.copertura?.dura === 1.5 && !d.copertura, "una copertura che finisce prima del taglio non passa alla seconda metà");
  const [e, f] = dividiSegmento({ tipo: "scena", scena_id: 1, da: 1, a: 5, parlato: "alfa beta gamma delta" }, 3, sc);
  ok(e.parlato === "alfa beta" && f.parlato === "gamma delta" && e.da === 1 && f.a === 5, "su un pezzo già tagliato si divide il suo parlato, non la battuta");
}

// ── La voce, le parole, lo zoom ──────────────────────────────────────────
{
  const conVoce = { audio_url: "voce", video_url: "clip" };
  ok(sorgenteVoce(conVoce) === "voce" && sorgenteVoce({ audio_url: null, video_url: "clip" }) === "clip", "la voce che si sente: la traccia separata, altrimenti la clip");
  ok(nativoMuto({ tipo: "scena", scena_id: 1 }, conVoce, false), "con la voce separata l'audio della clip tace");
  ok(!nativoMuto({ tipo: "scena", scena_id: 1 }, { audio_url: null }, false), "senza, la clip si sente");
  ok(nativoMuto({ tipo: "scena", scena_id: 1 }, { audio_url: null }, true), "con la voce unica tace sempre");
  ok(nativoMuto({ tipo: "scena", scena_id: 1, muta: true }, { audio_url: null }, false), "«muta» tace");

  const parole = [
    { testo: "uno", da: 0.1, a: 0.3 }, { testo: "due", da: 0.35, a: 0.5 }, { testo: "tre", da: 0.55, a: 0.7 },
    { testo: "quattro", da: 0.75, a: 1.0 },
    { testo: "cinque", da: 2.0, a: 2.3 }, // dopo un respiro lungo
    { testo: "sei", da: 4.9, a: 5.3 }, // a cavallo del taglio: centro 5,1
  ];
  const r = sottotitoliDaParole(parole, 0, 5);
  ok(r.map((x) => x.testo).join("|") === "uno due tre|quattro|cinque", `gruppi da tre, spezzati sul respiro, la parola a cavallo va dove si sente di più: ${r.map((x) => x.testo).join("|")}`);
  ok(Math.abs(r[0].da - 0.1) < 0.001 && Math.abs(r[0].a - 0.7) < 0.001, "tempi veri, relativi al pezzo");
  const r2 = sottotitoliDaParole(parole, 1.8, 6);
  ok(r2[0].testo === "cinque" && Math.abs(r2[0].da - 0.2) < 0.001, "da un pezzo tagliato più avanti, i tempi ripartono dal taglio");
  ok(sottotitoliDaParole(null, 0, 5).length === 0 && sottotitoliDaParole(parole, 3, 3).length === 0, "senza parole o senza durata: niente (si stima)");
  ok(rigaAl(r, 0.2) === "uno due tre" && rigaAl(r, 1.5) === null && rigaAl(r, 0.72) === "uno due tre", "la riga resta un soffio dopo la fine, mai nel buco lungo");
  ok(rigaAl(r, 0.8) === "quattro", "quando comincia la parola dopo, vince quella che si sta dicendo");

  const segs: Segmento[] = [
    { tipo: "scena", scena_id: 1, a: 2 }, { tipo: "scena", scena_id: 1, da: 2.5, a: 4 }, { tipo: "scena", scena_id: 1, da: 4.5 },
    { tipo: "scena", scena_id: 2 },
    { tipo: "scena", scena_id: 3 }, { tipo: "scena", scena_id: 3, da: 3, zoom: 1.3 }, { tipo: "scena", scena_id: 3, da: 5, copertura: { scena_id: 9 } },
  ];
  const z = alternaZoom(segs);
  const zz = z.segmenti.map((x) => (x.tipo === "scena" ? x.zoom ?? 1 : 0));
  ok(zz.join(",") === "1,1.12,1,1,1,1.3,1", `alternato sui pezzi della stessa clip, mai sulla prima, uno zoom a mano resta, un pezzo coperto no: ${zz.join(",")}`);
  ok(z.cambiati === 1, "conta solo quelli che ha cambiato lui");
  const norm = normalizzaMontaggio({ segmenti: [{ tipo: "scena", scena_id: 1, zoom: 9 }, { tipo: "scena", scena_id: 1, zoom: 1 }, { tipo: "scena", scena_id: 1, zoom: "x" }] }, scene).montaggio.segmenti;
  ok(norm[0].tipo === "scena" && norm[0].zoom === ZOOM_MAX && norm[1].tipo === "scena" && norm[1].zoom === undefined && norm[2].tipo === "scena" && norm[2].zoom === undefined,
     "lo zoom arriva dal browser e si serra: mai oltre il massimo, 1 e i valori sporchi spariscono");
  const [h1, h2] = dividiSegmento({ tipo: "scena", scena_id: 1, zoom: 1.12 }, 3, scene[0]);
  ok(h1.zoom === 1.12 && h2.zoom === 1.12, "dividere un pezzo avvicinato tiene l'avvicinamento su entrambe le metà");
}

// La voce con un tempo suo (il doppiaggio): il pezzo è a 12 s dentro il
// video, la sua voce è un file che parte da zero.
{
  const lunga: ScenaPerMontaggio[] = [{ id: 9, idx: 1, beat: "parlato", speech: "Ciao a tutti.", duration_s: 30, video_url: "orig", start_image_url: null, audio_url: "voce9" }];
  const { montaggio: mv } = normalizzaMontaggio({ versione: 1, overlay: [], sottotitoli: false,
    segmenti: [{ tipo: "scena", scena_id: 9, da: 12, a: 16, muta: true, voce_da: 0 }] }, lunga);
  const sv = mv.segmenti[0] as Extract<Segmento, { tipo: "scena" }>;
  ok(sv.voce_da === 0, `la normalizzazione tiene voce_da = 0 (avuto ${sv.voce_da})`);
  ok(voceDa(sv) === 0, "la voce del pezzo doppiato parte dall'inizio del SUO file, non dal taglio");
  ok(voceDa({ tipo: "scena", scena_id: 1, da: 3 }) === 3, "senza voce_da la voce segue il taglio, come prima");
  const [d1, d2] = dividiSegmento(sv, 14, lunga[0]);
  ok(d1.voce_da === 0 && d2.voce_da === 2, `dividere a 14 s: la seconda metà riprende la voce a 2 s (avuto ${d2.voce_da})`);
  const [r1] = riportaSegmenti([{ tipo: "scena", scena_id: 9, da: 12, a: 16 }], [sv]);
  ok((r1 as { voce_da?: number }).voce_da === 0, "il montatore AI non perde la voce_da di un pezzo che c'era già");
  const { montaggio: mx } = normalizzaMontaggio({ versione: 1, overlay: [], sottotitoli: false,
    segmenti: [{ tipo: "scena", scena_id: 9, da: 2, voce_da: -4 }] }, lunga);
  ok((mx.segmenti[0] as { voce_da?: number }).voce_da === undefined, "una voce_da negativa dal browser si scarta");
}

// ── La ripresa unica Omni: l'allungamento contiene già la prima parte ────
{
  const r: ScenaPerMontaggio[] = [
    { id: 50, idx: 0, beat: "La ripresa", speech: "Prima parte.", duration_s: 15, video_url: "base15", start_image_url: null, audio_url: null },
    { id: 51, idx: 1, beat: "L'allungamento", speech: "Seconda parte.", duration_s: 25, video_url: "ext25", start_image_url: null, audio_url: null, estende_scena_id: 50 },
  ];
  const m = montaggioDaScene(r);
  const ids = m.segmenti.map((x) => x.tipo === "scena" ? x.scena_id : 0);
  ok(ids.join() === "51", `la prima parte non si ripete: ${ids.join()}`);
  const tot = m.segmenti.reduce((t, x) => t + durataSegmento(x, r.find((y) => x.tipo === "scena" && y.id === x.scena_id) ?? null), 0);
  ok(Math.abs(tot - 25) < 0.01, `l'ad dura 25 s, non 40: ${tot}`);
  const seg = m.segmenti[0];
  ok(seg.tipo === "scena" && seg.parlato === "Prima parte. Seconda parte.", "i sottotitoli leggono le parole di tutte e due le parti");
  ok(montaggioPerRender(null, r, false) !== null, "senza montaggio salvato la ripresa unica passa dal montaggio di partenza");
  // Allungamento non ancora fatto: resta la prima parte.
  const solo = montaggioDaScene([r[0], { ...r[1], video_url: null }]);
  ok(solo.segmenti.some((x) => x.tipo === "scena" && x.scena_id === 50), "senza allungamento la prima parte si monta");
}

console.log(ko === 0 ? "tutto ok" : `${ko} falliti`);
process.exit(ko === 0 ? 0 : 1);
