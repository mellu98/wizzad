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
