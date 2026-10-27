// Fotogrammi estratti NEL BROWSER da un video (locale o dal nostro archivio),
// per farli guardare a un modello. Il server non esegue ffmpeg: il file è già
// qui, e un canvas basta. Solo lato client — usa document.

/**
 * I fotogrammi da far guardare al modello, estratti QUI: il file è già nel
 * browser (o raggiungibile dallo storage, che risponde con CORS aperto), e il
 * server non esegue ffmpeg. JPEG a 512 px: bastano per dire cosa si vede e
 * pesano poche decine di KB ciascuno. Un fotogramma che non si legge si salta;
 * nessun fotogramma è un errore che si dice, non una scheda inventata.
 */
export function fotogrammiDa(src: string, istanti: number[], remoto: boolean): Promise<string[]> {
  return new Promise((risolvi) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "auto"; v.playsInline = true;
    if (remoto) v.crossOrigin = "anonymous";
    const out: string[] = [];
    let i = 0;
    const fine = () => { clearTimeout(timer); v.removeAttribute("src"); v.load(); risolvi(out); };
    const timer = setTimeout(fine, 25_000);
    const prossimo = () => {
      if (i >= istanti.length) { fine(); return; }
      v.currentTime = Math.min(istanti[i], Math.max(0, (v.duration || istanti[i]) - 0.05));
    };
    v.onseeked = () => {
      try {
        const w = 512, h = Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 512) || 512;
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d")?.drawImage(v, 0, 0, w, h);
        out.push(c.toDataURL("image/jpeg", 0.72));
      } catch { /* un fotogramma che non si legge (CORS, codec) si salta */ }
      i += 1; prossimo();
    };
    v.onloadeddata = () => prossimo();
    v.onerror = fine;
    v.src = src;
  });
}

/**
 * Le differenze fra fotogrammi consecutivi, a `fps` al secondo, su una
 * miniatura larga 48 px in grigio: è la misura con cui `tagliDaDifferenze`
 * trova le inquadrature, ed è la stessa con cui la sua soglia è stata tarata.
 *
 * La soglia è stata tarata con ffmpeg; provata poi in Chromium sullo stesso
 * video, la misura del canvas coincide entro pochi punti senza nessun fattore
 * di scala (i due tagli più deboli: 44 e 46 con ffmpeg, 44 e 45 qui). Una
 * correzione «teorica» per la scala TV del grigio li portava a 38 e 39, sotto
 * la soglia: era sbagliata, e si è vista solo misurando.
 *
 * Va chiamata su un indirizzo che si può spostare (`URL.createObjectURL` del
 * file): un server che ignora le richieste a intervalli lascia il video fermo
 * sul primo fotogramma, e ogni differenza esce zero.
 */
export function differenzeFotogrammi(src: string, fps = 4, remoto = false): Promise<{ diffs: number[]; durata: number }> {
  return new Promise((risolvi) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "auto"; v.playsInline = true;
    if (remoto) v.crossOrigin = "anonymous";
    const diffs: number[] = [];
    let prec: Float32Array | null = null;
    let t = 0;
    let canvas: HTMLCanvasElement | null = null;
    const fine = () => { clearTimeout(timer); const d = v.duration || 0; v.removeAttribute("src"); v.load(); risolvi({ diffs, durata: d }); };
    const timer = setTimeout(fine, 120_000);
    v.onseeked = () => {
      try {
        if (!canvas) {
          canvas = document.createElement("canvas");
          canvas.width = 48;
          canvas.height = Math.max(1, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 48));
        }
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          const grigio = new Float32Array(px.length / 4);
          for (let i = 0; i < grigio.length; i += 1) grigio[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
          if (prec) {
            let s = 0;
            for (let i = 0; i < grigio.length; i += 1) s += Math.abs(grigio[i] - prec[i]);
            diffs.push(s / grigio.length);
          }
          prec = grigio;
        }
      } catch { /* un fotogramma che non si legge: la differenza manca, il taglio no */ }
      t += 1 / fps;
      if (t >= (v.duration || 0) - 0.05) { fine(); return; }
      v.currentTime = t;
    };
    v.onloadeddata = () => { v.currentTime = 0.001; };
    v.onerror = fine;
    v.src = src;
  });
}

/**
 * Il punto esatto di ogni taglio: a 4 fotogrammi al secondo si sa solo che il
 * taglio cade fra due campioni, cioè fino a un quarto di secondo prima. Qui
 * si riguarda quel quarto di secondo a 30 al secondo e si prende il salto più
 * grande. Sull'ad vera i tagli trovati a 4 al secondo arrivavano fino a 0,25 s
 * in ritardo: in un rifacimento che riusa l'originale, è un lampo
 * dell'inquadratura dopo in coda a quella prima.
 */
export function affinaTagli(src: string, tagli: number[], passo = 4, remoto = false): Promise<number[]> {
  return new Promise((risolvi) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "auto"; v.playsInline = true;
    if (remoto) v.crossOrigin = "anonymous";
    const out = [...tagli];
    const canvas = document.createElement("canvas");
    let ctx: CanvasRenderingContext2D | null = null;
    let k = 0;
    let istanti: number[] = [];
    let j = 0;
    let prec: Float32Array | null = null;
    let meglio = { t: 0, d: -1 };
    const fine = () => { clearTimeout(timer); v.removeAttribute("src"); v.load(); risolvi(out); };
    const timer = setTimeout(fine, 90_000);
    const grigio = (): Float32Array | null => {
      if (!ctx) return null;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const g = new Float32Array(px.length / 4);
      for (let i = 0; i < g.length; i += 1) g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      return g;
    };
    const prossimoTaglio = () => {
      while (k < tagli.length && tagli[k] <= 0) k += 1;
      if (k >= tagli.length) { fine(); return; }
      const t = tagli[k];
      istanti = Array.from({ length: Math.round(30 / passo) + 2 }, (_, i) => Math.max(0, t - 1 / passo - 1 / 30 + i / 30));
      j = 0; prec = null; meglio = { t, d: -1 };
      v.currentTime = istanti[0];
    };
    v.onseeked = () => {
      try {
        const g = grigio();
        if (g && prec) {
          let s = 0;
          for (let i = 0; i < g.length; i += 1) s += Math.abs(g[i] - prec[i]);
          if (s > meglio.d) meglio = { t: istanti[j], d: s };
        }
        prec = g;
      } catch { /* un fotogramma che non si legge non sposta il taglio */ }
      j += 1;
      if (j < istanti.length) { v.currentTime = istanti[j]; return; }
      out[k] = Math.round(meglio.t * 100) / 100;
      k += 1;
      prossimoTaglio();
    };
    v.onloadeddata = () => {
      canvas.width = 48;
      canvas.height = Math.max(1, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 48));
      ctx = canvas.getContext("2d", { willReadFrequently: true });
      prossimoTaglio();
    };
    v.onerror = fine;
    v.src = src;
  });
}
