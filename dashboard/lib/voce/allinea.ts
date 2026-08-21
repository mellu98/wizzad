// La MODALITÀ B: la tua voce vera, tagliata sulle scene.
//
// Registri (o carichi) te stesso che leggi il copione, e il sistema deve
// capire DOVE finisce una scena e comincia la prossima. Non si indovina dal
// silenzio: due scene possono essere attaccate e una pausa può cadere in
// mezzo a una frase. Si allinea il TESTO all'audio.
//
// I tempi parola per parola li dà già Scribe (`trascrivi`). Qui c'è la parte
// che mancava: incollare quelle parole alle battute dello storyboard, in
// ordine, tollerando che chi legge non sia un robot — salta una parola,
// ne aggiunge una, dice «eh» in mezzo.
//
// Funzione PURA: riceve le parole trascritte e le battute, restituisce i
// confini. Nessuna chiamata, nessun I/O — un allineamento si verifica
// riproducendolo, e con la rete dentro non si riproduce.

export type Parola = { testo: string; da: number; a: number };
export type Battuta = { id: number; idx: number; speech: string };
export type Taglio = {
  id: number; idx: number;
  /** secondi di inizio e fine nel file registrato */
  da: number; a: number;
  /** quante parole della battuta sono state riconosciute, su quante ne ha */
  aggancio: number;
  /** true quando l'aggancio è debole: si dichiara invece di far finta */
  incerto: boolean;
};

const pulisci = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();

/** Quanto due parole si somigliano: 1 identiche, 0 estranee. */
function simile(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 3 || b.length < 3) return a === b ? 1 : 0;
  // Somiglianza di Dice sui bigrammi: robusta agli errori di trascrizione
  // («perché» → «perche», «un'ad» → «una ad») senza essere permissiva.
  const bi = (s: string) => { const o = new Set<string>(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; };
  const A = bi(a), B = bi(b);
  let c = 0; for (const x of A) if (B.has(x)) c++;
  return (2 * c) / (A.size + B.size);
}

/**
 * Dove finisce ogni battuta dentro la registrazione.
 *
 * Scorre le parole una sola volta e avanza di battuta in battuta: l'ordine
 * del copione è l'ordine della lettura, e usarlo è ciò che rende l'aggancio
 * stabile invece di cercare la frase migliore ovunque (che su un copione con
 * frasi simili sbaglia clamorosamente).
 */
export function allinea(parole: Parola[], battute: Battuta[]): Taglio[] {
  const out: Taglio[] = [];
  if (parole.length === 0 || battute.length === 0) return out;

  const P = parole.map((p) => ({ ...p, n: pulisci(p.testo) })).filter((p) => p.n);
  let cursore = 0;

  battute.forEach((b, k) => {
    const attese = pulisci(b.speech).split(" ").filter(Boolean);
    if (attese.length === 0) {
      out.push({ id: b.id, idx: b.idx, da: 0, a: 0, aggancio: 0, incerto: true });
      return;
    }
    const inizio = cursore;
    let prese = 0;
    // Si consumano le parole finché quelle attese finiscono, saltando le
    // intruse (respiri, ripetizioni) ma senza andare oltre: una finestra di
    // tolleranza proporzionale alla lunghezza della battuta.
    const tolleranza = Math.max(4, Math.round(attese.length * 0.4));
    let salti = 0;
    let i = cursore;
    for (const att of attese) {
      let trovata = -1;
      for (let j = i; j < Math.min(P.length, i + 1 + tolleranza); j++) {
        if (simile(P[j].n, att) >= 0.72) { trovata = j; break; }
      }
      if (trovata >= 0) { prese++; i = trovata + 1; }
      else { salti++; if (salti > tolleranza) break; }
    }
    const fine = Math.max(i, inizio + 1);
    const da = P[Math.min(inizio, P.length - 1)]?.da ?? 0;
    // La fine è l'inizio della parola successiva quando c'è: tagliare
    // sull'ultima parola della battuta mangia la sua coda.
    const ultima = P[Math.min(fine, P.length) - 1];
    const successiva = P[fine];
    const a = successiva ? (ultima ? (ultima.a + successiva.da) / 2 : successiva.da) : (ultima?.a ?? da);

    const aggancio = prese / attese.length;
    out.push({
      id: b.id, idx: b.idx,
      da: Number(da.toFixed(3)), a: Number(Math.max(a, da + 0.2).toFixed(3)),
      aggancio: Number(aggancio.toFixed(2)),
      // Sotto il 60% delle parole riconosciute il taglio è un'ipotesi, non
      // una misura: si dichiara, così chi monta sa dove guardare.
      incerto: aggancio < 0.6,
    });
    cursore = fine;
    // L'ultima battuta arriva in fondo al file: nessuno legge oltre.
    if (k === battute.length - 1) out[out.length - 1].a = Number((P[P.length - 1]?.a ?? a).toFixed(3));
  });

  return out;
}
