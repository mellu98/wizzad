"use client";

// Il caricamento dei media, fatto bene.
//
// Un <video> che non ha ancora il primo frame è un rettangolo nero coi
// controlli sopra: sembra rotto, non in arrivo. Qui ogni media parte
// invisibile sopra uno shimmer morbido col logo ◈ che pulsa — lo stile di
// caricamento dei videogiochi — e appare con una dissolvenza solo quando il
// file è DAVVERO arrivato. Se il file fallisce (URL del provider scaduto),
// lo shimmer si ferma e lo dice, invece di lasciare il nero muto.

import { useEffect, useRef, useState } from "react";

function Velo({ stato }: { stato: "carica" | "errore" }) {
  return (
    <span className={`jv-velo ${stato}`} aria-hidden>
      {stato === "carica"
        ? <i className="jv-velo-logo">◈</i>
        : <i className="jv-velo-ko">file scaduto</i>}
    </span>
  );
}

export function VideoShade(props: React.VideoHTMLAttributes<HTMLVideoElement>) {
  const [stato, setStato] = useState<"carica" | "ok" | "errore">("carica");
  const ref = useRef<HTMLVideoElement>(null);
  // L'evento può scattare PRIMA che React attacchi l'handler (file in cache,
  // pagina idratata dopo): al mount si controlla lo stato vero dell'elemento,
  // o il velo resterebbe per sempre su un media già arrivato.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (v.readyState >= 2) setStato("ok");
    else if (v.error) setStato("errore");
  }, []);
  return (
    <span className={`jv-media ${stato === "ok" ? "on" : ""}`}>
      {stato !== "ok" && <Velo stato={stato} />}
      <video
        ref={ref}
        {...props}
        onLoadedData={(e) => { setStato("ok"); props.onLoadedData?.(e); }}
        onError={(e) => { setStato("errore"); props.onError?.(e); }}
      />
    </span>
  );
}

export function ImgShade(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [stato, setStato] = useState<"carica" | "ok" | "errore">("carica");
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const i = ref.current;
    if (!i || !i.complete) return;
    setStato(i.naturalWidth > 0 ? "ok" : "errore");
  }, []);
  return (
    <span className={`jv-media ${stato === "ok" ? "on" : ""}`}>
      {stato !== "ok" && <Velo stato={stato} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={ref}
        {...props} alt={props.alt ?? ""}
        onLoad={(e) => { setStato("ok"); props.onLoad?.(e); }}
        onError={(e) => { setStato("errore"); props.onError?.(e); }}
      />
    </span>
  );
}
