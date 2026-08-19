"use client";

import { useEffect } from "react";

// L'ingresso morbido delle sezioni della vetrina.
//
// Un solo osservatore per tutta la pagina: ogni elemento con `data-reveal`
// parte spostato e trasparente (CSS) e riceve la classe `on` quando entra
// nel viewport. Chi preferisce il movimento ridotto non vede nessuna
// animazione: il CSS parte visibile e questo script non toglie niente.
export default function SitoReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.body.classList.add("lp2-anima");
    const oss = new IntersectionObserver((voci) => {
      for (const v of voci) {
        if (v.isIntersecting) {
          v.target.classList.add("on");
          oss.unobserve(v.target);
        }
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.1 });
    document.querySelectorAll("[data-reveal]").forEach((el) => oss.observe(el));
    return () => { oss.disconnect(); document.body.classList.remove("lp2-anima"); };
  }, []);
  return null;
}
