// Cosa si legge da un account seguito.
//
// È la parte che vale davvero del social tracker: non «quanti follower ha»,
// che si vede aprendo il profilo, ma le tre cose che il profilo NON dice —
// quanto sta crescendo, quanto spesso pubblica, e quali post hanno fatto
// molto più della sua media.
//
// L'outlier è il numero che conta: un post a 10× la mediana del suo autore ha
// trovato qualcosa, e quel qualcosa (l'hook, il formato, l'argomento) è
// copiabile. Si misura sulla MEDIANA e non sulla media proprio per questo —
// la media di dieci post con un milione di views dentro è già l'outlier, e
// confrontarci gli altri non dice niente.
//
// Tutto puro e testabile: qui non si chiama niente.

export type Snapshot = {
  rilevato_il: string;
  follower: number | null;
  post_totali: number | null;
  like_totali: number | null;
  commenti_totali: number | null;
};

export type Post = {
  post_ref: string;
  url: string | null;
  titolo: string | null;
  pubblicato_il: string | null;
  views: number | null;
  likes: number | null;
  commenti: number | null;
};

export type Crescita = {
  /** la differenza fra la prima e l'ultima fotografia della finestra */
  follower: number | null;
  post: number | null;
  giorni: number;
  /** follower al giorno, quando la finestra copre almeno due rilevazioni */
  alGiorno: number | null;
};

/** La mediana: resiste all'outlier, che è esattamente ciò che stiamo cercando. */
export function mediana(valori: number[]): number {
  const v = valori.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (v.length === 0) return 0;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * La crescita fra la prima e l'ultima fotografia.
 *
 * Con una sola rilevazione restituisce zero giorni e `alGiorno` nullo: non è
 * una crescita nulla, è una crescita non ancora misurabile — e va detto, non
 * disegnato come una linea piatta.
 */
export function crescita(snapshots: Snapshot[]): Crescita {
  const ord = [...snapshots].sort((a, b) => +new Date(a.rilevato_il) - +new Date(b.rilevato_il));
  if (ord.length < 2) return { follower: null, post: null, giorni: 0, alGiorno: null };
  const primo = ord[0], ultimo = ord[ord.length - 1];
  const giorni = Math.max(
    0,
    (+new Date(ultimo.rilevato_il) - +new Date(primo.rilevato_il)) / 86_400_000,
  );
  const dFollower = primo.follower != null && ultimo.follower != null ? ultimo.follower - primo.follower : null;
  const dPost = primo.post_totali != null && ultimo.post_totali != null ? ultimo.post_totali - primo.post_totali : null;
  return {
    follower: dFollower,
    post: dPost,
    giorni: Math.round(giorni * 10) / 10,
    alGiorno: dFollower != null && giorni >= 1 ? Math.round(dFollower / giorni) : null,
  };
}

export type Costanza = {
  post: number;
  giorni: number;
  /** post a settimana, sul periodo coperto dai post noti */
  aSettimana: number | null;
  /** il buco più lungo fra due post, in giorni */
  pausaMax: number | null;
};

/** Quanto spesso pubblica: la variabile che si copia più facilmente di tutte. */
export function costanza(posts: Post[]): Costanza {
  const date = posts
    .map((p) => (p.pubblicato_il ? +new Date(p.pubblicato_il) : NaN))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (date.length < 2) return { post: date.length, giorni: 0, aSettimana: null, pausaMax: null };
  const giorni = (date[date.length - 1] - date[0]) / 86_400_000;
  let pausa = 0;
  for (let i = 1; i < date.length; i++) pausa = Math.max(pausa, (date[i] - date[i - 1]) / 86_400_000);
  return {
    post: date.length,
    giorni: Math.round(giorni * 10) / 10,
    aSettimana: giorni >= 1 ? Math.round((date.length / giorni) * 7 * 10) / 10 : null,
    pausaMax: Math.round(pausa * 10) / 10,
  };
}

export type Outlier = Post & {
  /** quante volte la mediana dell'account: 3 significa «tre volte il normale» */
  volte: number;
};

/**
 * I post che hanno fatto molto più del normale per QUEL profilo.
 *
 * La soglia è un parametro e non una costante nascosta: su un account che
 * pubblica poco basta 2×, su uno che pubblica ogni giorno serve di più.
 */
export function outlier(posts: Post[], soglia = 2.5): { mediana: number; fuori: Outlier[] } {
  const conViews = posts.filter((p) => Number.isFinite(Number(p.views)) && Number(p.views) > 0);
  const med = mediana(conViews.map((p) => Number(p.views)));
  if (med <= 0) return { mediana: 0, fuori: [] };
  const fuori = conViews
    .map((p) => ({ ...p, volte: Math.round((Number(p.views) / med) * 10) / 10 }))
    .filter((p) => p.volte >= soglia)
    .sort((a, b) => b.volte - a.volte);
  return { mediana: med, fuori };
}

const num = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("it-IT", { useGrouping: true }).format(n));
const giorno = (v: string | null) => (v ? new Date(v).toISOString().slice(0, 10) : "—");

/**
 * Il dossier in Markdown.
 *
 * Esiste per una ragione precisa: si incolla in Claude e gli si chiede cosa
 * sta funzionando. Il CSV serve a un foglio di calcolo, il Markdown a un
 * modello — e il secondo è l'uso vero di questi numeri.
 */
export function dossierMarkdown(
  account: { piattaforma: string; handle: string; nome: string | null },
  snapshots: Snapshot[],
  posts: Post[],
): string {
  const c = crescita(snapshots);
  const k = costanza(posts);
  const o = outlier(posts);
  const ultimo = [...snapshots].sort((a, b) => +new Date(b.rilevato_il) - +new Date(a.rilevato_il))[0];

  const righe: string[] = [];
  righe.push(`# ${account.nome ?? account.handle} — ${account.piattaforma}`, "");
  righe.push(`Handle: \`${account.handle}\` · rilevazioni: ${snapshots.length} · post noti: ${posts.length}`, "");
  righe.push("## Stato");
  righe.push(`- follower: ${num(ultimo?.follower)}`);
  righe.push(`- post totali: ${num(ultimo?.post_totali)}`);
  righe.push(`- ultima rilevazione: ${ultimo ? new Date(ultimo.rilevato_il).toISOString().slice(0, 16).replace("T", " ") : "—"}`, "");
  righe.push("## Crescita");
  righe.push(c.giorni > 0
    ? `- ${num(c.follower)} follower in ${c.giorni} giorni${c.alGiorno != null ? ` (${num(c.alGiorno)}/giorno)` : ""}`
    : "- non ancora misurabile: serve più di una rilevazione");
  righe.push("");
  righe.push("## Costanza");
  righe.push(k.aSettimana != null
    ? `- ${k.post} post in ${k.giorni} giorni · ${k.aSettimana}/settimana · pausa più lunga ${k.pausaMax} giorni`
    : "- non ancora misurabile: servono almeno due post con data");
  righe.push("");
  righe.push("## Outlier virali");
  if (o.fuori.length === 0) {
    righe.push(`- nessuno sopra la soglia (mediana views: ${num(o.mediana)})`);
  } else {
    righe.push(`Mediana views dell'account: ${num(o.mediana)}`, "");
    righe.push("| views | × mediana | data | post |", "| --- | --- | --- | --- |");
    for (const p of o.fuori.slice(0, 20)) {
      righe.push(`| ${num(p.views)} | ${p.volte}× | ${giorno(p.pubblicato_il)} | ${(p.titolo ?? p.url ?? p.post_ref).slice(0, 80)} |`);
    }
  }
  righe.push("", "## Tutti i post noti", "", "| data | views | like | commenti | post |", "| --- | --- | --- | --- | --- |");
  for (const p of [...posts].sort((a, b) => +new Date(b.pubblicato_il ?? 0) - +new Date(a.pubblicato_il ?? 0)).slice(0, 100)) {
    righe.push(`| ${giorno(p.pubblicato_il)} | ${num(p.views)} | ${num(p.likes)} | ${num(p.commenti)} | ${(p.titolo ?? p.url ?? p.post_ref).slice(0, 80)} |`);
  }
  righe.push("");
  return righe.join("\n");
}

/** Lo stesso materiale per un foglio di calcolo. */
export function dossierCsv(posts: Post[]): string {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const righe = [["data", "views", "like", "commenti", "titolo", "url"].join(",")];
  for (const p of posts) {
    righe.push([giorno(p.pubblicato_il), p.views ?? "", p.likes ?? "", p.commenti ?? "", esc(p.titolo), esc(p.url)].join(","));
  }
  return righe.join("\n");
}
