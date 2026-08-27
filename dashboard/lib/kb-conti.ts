// Le procedure del team: chi vede cosa, e a che punto è.
//
// File **puro** — nessuna query, nessun I/O — e non è una preferenza di stile:
// qui si decide un CONFINE. Chi entra come ospite deve vedere il suo spazio e
// nient'altro, e una decisione così si verifica riproducendola, non provandola
// a mano una volta e sperando.
//
// Prove in `scripts/prova-kb.ts`.

export type Spazio = {
  id: number;
  nome: string;
  slug: string;
  descrizione: string | null;
  icona: string | null;
  ordine: number;
  /** un percorso si legge in ordine e si completa; un manuale si consulta */
  percorso: boolean;
};

export type Pagina = {
  id: number;
  spazio_id: number;
  parent_id: number | null;
  titolo: string;
  slug: string;
  ordine: number;
  pubblicata: boolean;
};

export type Accesso = {
  spazio_id: number;
  email: string;
  ruolo: "lettore" | "redattore";
};

/** Chi sta guardando: la sessione ridotta a ciò che serve a decidere. */
export type Chi = {
  email: string | null;
  /** owner | member | superadmin | ospite */
  ruolo: string | null;
  /** il brand della sessione: un ospite di un brand non entra in quello di un altro */
  brand: string | null;
};

export type Permesso = {
  puoLeggere: boolean;
  puoScrivere: boolean;
  /** perché: serve a scrivere un rifiuto che si capisce, non un 403 muto */
  motivo: string;
};

const stessa = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Cosa può fare questa persona su questo spazio.
 *
 * Le procedure sono uno strumento **interno**: non sono una funzione che il
 * cliente compra. Perciò l'unica scorciatoia è il superadmin, che le
 * gestisce; **tutti gli altri — owner del tenant compreso — vedono soltanto
 * ciò a cui sono stati invitati**, e con il ruolo scritto sull'invito.
 *
 * È il punto in cui questa versione cambia rispetto alla prima, e vale la
 * pena scriverlo: prima un owner vedeva gli spazi del suo brand senza invito.
 * Aveva senso finché le procedure erano una stanza del prodotto; non ne ha
 * più da quando sono la cassetta degli attrezzi di chi il prodotto lo
 * consegna. Un accesso senza riga è un accesso che non esiste — non
 * «probabilmente sì»: no.
 *
 * L'ospite di un brand non entra nello spazio di un altro nemmeno con un
 * invito rimasto lì: il brand si controlla PRIMA dell'invito, perché un invito
 * è una riga e i brand sono aziende diverse.
 */
export function permesso(chi: Chi, spazio: Spazio, accessi: Accesso[], brandSpazio: string): Permesso {
  if (chi.ruolo === "superadmin") {
    return { puoLeggere: true, puoScrivere: true, motivo: "superadmin" };
  }
  if (!chi.email) {
    return { puoLeggere: false, puoScrivere: false, motivo: "serve l'accesso: nessuna sessione" };
  }
  // Il confine fra aziende viene prima di tutto il resto.
  if (!stessa(chi.brand, brandSpazio)) {
    return { puoLeggere: false, puoScrivere: false, motivo: "questo spazio è di un altro account" };
  }
  const inv = accessi.find((a) => a.spazio_id === spazio.id && stessa(a.email, chi.email));
  // Il coach legge il manuale del suo brand senza invito.
  //
  // Non è un'eccezione al confine: è la stessa regola letta bene. L'invito
  // esiste per far entrare qualcuno DA FUORI in una stanza sola; un coach non
  // è un ospite, è chi il prodotto lo consegna, e le procedure sono lo
  // strumento con cui conduce la call. Chiedere un invito per spazio significa
  // che il giorno in cui si crea uno spazio nuovo il coach non lo vede — e non
  // lo scopre nessuno, perché da fuori sembra che il manuale non esista.
  //
  // Leggere sì, scrivere no: per scrivere serve comunque un invito da
  // redattore. Un manuale che chi lo esegue può riscrivere non è più il
  // manuale del capo team.
  if (!inv && chi.ruolo === "coach") {
    return { puoLeggere: true, puoScrivere: false, motivo: "coach del brand" };
  }
  if (!inv) {
    return { puoLeggere: false, puoScrivere: false, motivo: "nessun invito per questo spazio" };
  }
  return {
    puoLeggere: true,
    puoScrivere: inv.ruolo === "redattore",
    motivo: `invitato come ${inv.ruolo}`,
  };
}

/** Gli spazi che questa persona può aprire. È l'elenco che vede entrando. */
export function spaziVisibili(chi: Chi, spazi: Spazio[], accessi: Accesso[], brand: string): Spazio[] {
  return spazi
    .filter((s) => permesso(chi, s, accessi, brand).puoLeggere)
    .sort((a, b) => a.ordine - b.ordine || a.nome.localeCompare(b.nome));
}

export type Nodo = Pagina & { figli: Nodo[] };

/**
 * L'indice annidato di uno spazio.
 *
 * Le pagine orfane — quelle il cui padre è stato eliminato o sta in un altro
 * spazio — risalgono alla radice invece di sparire: una procedura che non si
 * vede più perché il suo capitolo è stato cancellato è peggio di una fuori
 * posto, e chi legge non ha modo di sapere che esisteva.
 */
export function albero(pagine: Pagina[], opts: { soloPubblicate?: boolean } = {}): Nodo[] {
  const vive = opts.soloPubblicate ? pagine.filter((p) => p.pubblicata) : pagine;
  const perId = new Map(vive.map((p) => [p.id, { ...p, figli: [] as Nodo[] }]));
  const radici: Nodo[] = [];
  for (const n of perId.values()) {
    const padre = n.parent_id != null ? perId.get(n.parent_id) : null;
    if (padre && padre.id !== n.id) padre.figli.push(n);
    else radici.push(n);
  }
  const ordina = (l: Nodo[]): Nodo[] =>
    l.sort((a, b) => a.ordine - b.ordine || a.titolo.localeCompare(b.titolo))
      .map((n) => ({ ...n, figli: ordina(n.figli) }));
  return ordina(radici);
}

/** L'ordine di lettura di un percorso: l'indice, appiattito come si legge. */
export function inOrdine(nodi: Nodo[]): Pagina[] {
  const out: Pagina[] = [];
  const giu = (l: Nodo[]) => l.forEach((n) => { out.push(n); giu(n.figli); });
  giu(nodi);
  return out;
}

export type Avanzamento = {
  lette: number;
  totali: number;
  /** 0–100, arrotondata. `null` quando non c'è niente da leggere. */
  percentuale: number | null;
  /** la prossima da leggere: è l'unica cosa che serve a chi sta seguendo */
  prossima: Pagina | null;
};

/**
 * A che punto è una persona in questo spazio.
 *
 * Ha senso su un PERCORSO, dove le pagine si leggono in ordine e finiscono;
 * su un manuale di consultazione una percentuale è un numero che non vuol
 * dire niente — e infatti chi chiama decide se mostrarla.
 *
 * «La prossima» è la prima non letta nell'ordine dell'indice, non «una a
 * caso fra quelle che mancano»: in un percorso l'ordine è il contenuto.
 */
export function avanzamento(pagine: Pagina[], lette: Set<number>): Avanzamento {
  const ordinate = inOrdine(albero(pagine, { soloPubblicate: true }));
  const totali = ordinate.length;
  const quante = ordinate.filter((p) => lette.has(p.id)).length;
  return {
    lette: quante,
    totali,
    percentuale: totali === 0 ? null : Math.round((quante / totali) * 100),
    prossima: ordinate.find((p) => !lette.has(p.id)) ?? null,
  };
}

/** Uno slug stabile da un titolo: è la parte dell'URL, e non deve cambiare
 *  aspetto a ogni salvataggio. */
export function slug(titolo: string): string {
  return titolo
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "senza-titolo";
}

// ── Il testo di una procedura ─────────────────────────────────────────────
//
// Una procedura si scrive in markdown, perché è come la gente scrive già.
// Ma il testo lo scrivono ALTRE PERSONE — un fornitore invitato, un
// collaboratore — quindi non diventa mai HTML: viene tradotto in blocchi
// tipizzati che React disegna come elementi. Nessun `dangerouslySetInnerHTML`,
// quindi nessuna superficie da bonificare: quello che non è previsto qui non
// arriva in pagina, invece di arrivarci sbagliato.

export type Inline =
  | { t: "testo"; v: string }
  | { t: "forte"; v: string }
  | { t: "codice"; v: string }
  | { t: "link"; v: string; href: string };

export type Blocco =
  | { b: "titolo"; livello: 1 | 2 | 3; testo: Inline[] }
  | { b: "para"; testo: Inline[] }
  | { b: "elenco"; ordinato: boolean; voci: Inline[][] }
  | { b: "spunta"; voci: { fatta: boolean; testo: Inline[] }[] }
  | { b: "citazione"; testo: Inline[] }
  | { b: "codice"; lingua: string | null; testo: string }
  | { b: "tabella"; intestazioni: Inline[][]; righe: Inline[][][] }
  | { b: "riga" };

/**
 * Un URL che si può cliccare senza rimpianti.
 *
 * `javascript:` in un link scritto da un invitato è la falla classica di
 * ogni wiki: qui passano solo gli schemi che servono a una procedura, e
 * tutto il resto diventa testo — non un link rotto, testo.
 */
function hrefSicuro(u: string): string | null {
  const v = u.trim();
  if (/^(https?:|mailto:)/i.test(v)) return v;
  if (v.startsWith("/") || v.startsWith("#")) return v;
  return null;
}

export function inline(riga: string): Inline[] {
  const out: Inline[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(riga))) {
    if (m.index > ultimo) out.push({ t: "testo", v: riga.slice(ultimo, m.index) });
    if (m[1] != null) out.push({ t: "codice", v: m[1] });
    else if (m[2] != null) out.push({ t: "forte", v: m[2] });
    else {
      const href = hrefSicuro(m[4]);
      out.push(href ? { t: "link", v: m[3], href } : { t: "testo", v: m[0] });
    }
    ultimo = m.index + m[0].length;
  }
  if (ultimo < riga.length) out.push({ t: "testo", v: riga.slice(ultimo) });
  return out.length ? out : [{ t: "testo", v: "" }];
}

export function blocchi(corpo: string): Blocco[] {
  const righe = corpo.replace(/\r\n/g, "\n").split("\n");
  const out: Blocco[] = [];
  let para: string[] = [];

  const chiudiPara = () => {
    if (!para.length) return;
    out.push({ b: "para", testo: inline(para.join(" ")) });
    para = [];
  };

  for (let i = 0; i < righe.length; i += 1) {
    const r = righe[i];

    // Il blocco di codice si prende le sue righe così come sono: dentro, il
    // markdown non vale — è il punto di un blocco di codice.
    const fence = r.match(/^```(\w+)?\s*$/);
    if (fence) {
      chiudiPara();
      const dentro: string[] = [];
      i += 1;
      while (i < righe.length && !/^```/.test(righe[i])) { dentro.push(righe[i]); i += 1; }
      out.push({ b: "codice", lingua: fence[1] ?? null, testo: dentro.join("\n") });
      continue;
    }

    if (!r.trim()) { chiudiPara(); continue; }

    const h = r.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      chiudiPara();
      out.push({ b: "titolo", livello: h[1].length as 1 | 2 | 3, testo: inline(h[2]) });
      continue;
    }

    if (/^(-{3,}|\*{3,})\s*$/.test(r)) { chiudiPara(); out.push({ b: "riga" }); continue; }

    // Le spunte prima degli elenchi: `- [ ]` è anche `- `, e l'ordine dei
    // controlli decide quale dei due vince.
    const sp = r.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (sp) {
      chiudiPara();
      const voce = { fatta: sp[1].toLowerCase() === "x", testo: inline(sp[2]) };
      const ult = out[out.length - 1];
      if (ult?.b === "spunta") ult.voci.push(voce);
      else out.push({ b: "spunta", voci: [voce] });
      continue;
    }

    // Una tabella si riconosce solo con la riga dopo: `| a | b |` da solo è
    // testo, e diventa tabella soltanto se sotto c'è la riga di separazione.
    // Senza questo controllo qualunque frase con delle barre verticali
    // diventerebbe una griglia di una colonna.
    if (r.trim().startsWith("|") && /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/.test(righe[i + 1] ?? "")) {
      chiudiPara();
      const celle = (riga: string) =>
        riga.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => inline(c.trim()));
      const intestazioni = celle(r);
      const corpoRighe: Inline[][][] = [];
      i += 2;
      while (i < righe.length && righe[i].trim().startsWith("|")) {
        corpoRighe.push(celle(righe[i]));
        i += 1;
      }
      i -= 1;
      out.push({ b: "tabella", intestazioni, righe: corpoRighe });
      continue;
    }

    const li = r.match(/^\s*([-*]|\d+[.)])\s+(.*)$/);
    if (li) {
      chiudiPara();
      const ordinato = !/^[-*]$/.test(li[1]);
      const ult = out[out.length - 1];
      if (ult?.b === "elenco" && ult.ordinato === ordinato) ult.voci.push(inline(li[2]));
      else out.push({ b: "elenco", ordinato, voci: [inline(li[2])] });
      continue;
    }

    const q = r.match(/^>\s?(.*)$/);
    if (q) {
      chiudiPara();
      const ult = out[out.length - 1];
      if (ult?.b === "citazione") ult.testo.push({ t: "testo", v: " " + q[1] });
      else out.push({ b: "citazione", testo: inline(q[1]) });
      continue;
    }

    para.push(r.trim());
  }
  chiudiPara();
  return out;
}

/**
 * L'indice di una pagina: i suoi titoli, per saltarci sopra.
 *
 * Una procedura è lunga diciassette minuti di lettura, e chi la apre dieci
 * minuti prima di una call non la legge: cerca la sezione che gli serve. Un
 * documento senza indice si scorre col rotellino, che è il motivo per cui
 * poi si smette di aprirlo.
 *
 * L'ancora è lo slug del testo, e si ripete uguale a ogni render: due render
 * dello stesso documento devono produrre gli stessi link, o un indirizzo
 * copiato non porta più da nessuna parte.
 */
export type VoceIndice = { livello: 1 | 2 | 3; testo: string; ancora: string };

export function indiceInterno(bl: Blocco[]): VoceIndice[] {
  const visti = new Map<string, number>();
  const out: VoceIndice[] = [];
  for (const b of bl) {
    if (b.b !== "titolo") continue;
    const testo = b.testo.map((x) => x.v).join("").trim();
    if (!testo) continue;
    const base = slug(testo) || "sezione";
    // Due sezioni con lo stesso titolo esistono davvero — «OUTCOME» quattro
    // volte — e due ancore uguali portano sempre alla prima.
    const n = (visti.get(base) ?? 0) + 1;
    visti.set(base, n);
    out.push({ livello: b.livello, testo, ancora: n === 1 ? base : `${base}-${n}` });
  }
  return out;
}

/** L'ancora di un titolo: la stessa regola di `indiceInterno`, per il render. */
export function ancore(bl: Blocco[]): string[] {
  const v = indiceInterno(bl);
  let i = 0;
  return bl.map((b) => (b.b === "titolo" && b.testo.map((x) => x.v).join("").trim() ? v[i++].ancora : ""));
}

/**
 * Il titolo dentro il corpo che ripete quello della pagina se ne va.
 *
 * L'export di Notion mette il titolo del documento come primo H1, e la
 * pagina lo mostra già in cima: leggerlo due volte di fila fa sembrare rotta
 * una pagina che non lo è.
 */
export function senzaTitoloDoppio(bl: Blocco[], titolo: string): Blocco[] {
  const primo = bl.findIndex((b) => b.b !== "riga");
  if (primo < 0) return bl;
  const b = bl[primo];
  if (b.b !== "titolo") return bl;
  const testo = b.testo.map((x) => x.v).join("").trim();
  if (slug(testo) !== slug(titolo)) return bl;
  return bl.filter((_, i) => i !== primo);
}

/** Quanto ci si mette a leggerla: 200 parole al minuto, dichiarate. */
export function minutiDiLettura(corpo: string): number {
  const parole = corpo.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(parole / 200));
}


/**
 * Il pezzo di testo attorno a una parola cercata.
 *
 * Un risultato senza contesto è un titolo: dice dove, non se è quello giusto.
 * Il taglio si ferma al confine di una parola — spezzarla a metà fa sembrare
 * il risultato un errore.
 */
export function estratto(corpo: string, cerca: string, intorno = 90): string {
  const testo = corpo.replace(/\s+/g, " ").trim();
  const q = cerca.trim().toLowerCase();
  if (!q) return testo.slice(0, intorno * 2);
  const i = testo.toLowerCase().indexOf(q);
  if (i < 0) return testo.slice(0, intorno * 2);

  let da = Math.max(0, i - intorno);
  let a = Math.min(testo.length, i + q.length + intorno);
  if (da > 0) { const sp = testo.indexOf(" ", da); if (sp > 0 && sp < i) da = sp + 1; }
  if (a < testo.length) { const sp = testo.lastIndexOf(" ", a); if (sp > i + q.length) a = sp; }

  return (da > 0 ? "…" : "") + testo.slice(da, a) + (a < testo.length ? "…" : "");
}

/** Dove cade la parola cercata dentro l'estratto: per accenderla, non per tagliarla. */
export function pezziEvidenziati(testo: string, cerca: string): { t: string; on: boolean }[] {
  const q = cerca.trim();
  if (!q) return [{ t: testo, on: false }];
  const out: { t: string; on: boolean }[] = [];
  const basso = testo.toLowerCase();
  const qb = q.toLowerCase();
  let da = 0;
  for (;;) {
    const i = basso.indexOf(qb, da);
    if (i < 0) break;
    if (i > da) out.push({ t: testo.slice(da, i), on: false });
    out.push({ t: testo.slice(i, i + q.length), on: true });
    da = i + q.length;
  }
  if (da < testo.length) out.push({ t: testo.slice(da), on: false });
  return out.length ? out : [{ t: testo, on: false }];
}
