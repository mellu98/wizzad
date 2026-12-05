"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MENU, PIEDE, sezioneDi } from "@/lib/wizzad/menu";

// Il menu a sinistra, come nell'artefatto: Crea (Ad video, Statiche,
// Contenuti), Libreria, Brand; in fondo Impostazioni e costi.
export default function Menu() {
  const path = usePathname() ?? "/wizzad";
  const { sezione, voce } = sezioneDi(path);
  return (
    <nav className="wz-menu" aria-label="Navigazione principale">
      <Link href="/wizzad" className="wz-logo">
        <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true">
          <g fill="none" stroke="#CBD2DC" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.5 4 L5 11.2 L5 17.5" /><path d="M22.5 4 L35 11.2 L35 17.5" />
            <path d="M5 22.5 L5 28.8 L17.5 36" /><path d="M35 22.5 L35 28.8 L22.5 36" />
          </g>
          <path d="M12.5 14 Q12.5 12 14.5 12 L25.5 12 Q27.5 12 27.5 14 L27.5 24.2 L20 30 L12.5 24.2 Z" fill="#1D4ED8" />
        </svg>
        <span>wizzad<b>.ai</b></span>
      </Link>
      {MENU.map((v) => (
        <div key={v.id}>
          <Link href={v.href} className={`wz-voce${sezione === v.id ? " on" : ""}`} aria-current={sezione === v.id && !voce ? "page" : undefined}>
            <span className="wz-segno" aria-hidden="true">{v.segno}</span>{v.etichetta}
          </Link>
          {v.sotto.length > 0 && (
            <div className="wz-sotto">
              {v.sotto.map((s) => (
                <Link key={s.id} href={s.href} className={voce === s.id ? "on" : ""} aria-current={voce === s.id ? "page" : undefined}>{s.etichetta}</Link>
              ))}
            </div>
          )}
        </div>
      ))}
      <div className="wz-piede">
        <Link href={PIEDE.href} className={`wz-voce${sezione === "impostazioni" ? " on" : ""}`} aria-current={sezione === "impostazioni" ? "page" : undefined}>
          <span className="wz-segno" aria-hidden="true">⚙</span>{PIEDE.etichetta}
        </Link>
      </div>
    </nav>
  );
}
