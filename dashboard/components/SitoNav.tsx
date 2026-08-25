"use client";

// La barra della vetrina, condivisa da tutte le pagine del sito.
//
// Una sola voce ha un menu — «Capacità» — perché è l'unica che nasconde
// davvero quattro pagine diverse. Il resto è piatto: un menu a tendina per
// due voci è un ostacolo, non una scorciatoia.
//
// Sotto i 860px la tendina non serve: il menu diventa una lista aperta, che
// su un telefono si legge meglio di qualunque cosa si apra al passaggio.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CAPACITA } from "@/lib/sito/capacita";
import SelettoreLingua from "@/components/SelettoreLingua";

const VOCI = [
  { href: "/come-funziona", label: "Come funziona" },
  { href: "/guide", label: "Guide" },
  { href: "/confronto", label: "Confronto" },
  { href: "/prezzi", label: "Prezzi" },
];

export default function SitoNav() {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  // La nav è vetro: sopra una banda scura il vetro chiaro diventa fango e i
  // testi scuri spariscono. Si guarda cosa c'è SOTTO la nav a ogni scroll e,
  // quando è una sezione scura, la pill si scurisce e i testi diventano
  // bianchi — il contrasto è un requisito, non un tema.
  const [suScuro, setSuScuro] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // Il mega-menu si apre in hover e si chiude in due tempi: un attimo di
  // grazia (fra la pill e il pannello c'è un vuoto di 10px, e senza il timer
  // il menu sparirebbe a metà strada del puntatore), poi un fade di uscita —
  // smontarlo di colpo era lo scatto che si vedeva togliendo l'hover.
  const [esce, setEsce] = useState(false);
  const chiudiT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fineT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fermaTimer = () => {
    if (chiudiT.current) clearTimeout(chiudiT.current);
    if (fineT.current) clearTimeout(fineT.current);
  };
  const apriMega = () => { fermaTimer(); setEsce(false); setMenu(true); };
  const chiudiMega = (subito = false) => {
    fermaTimer();
    chiudiT.current = setTimeout(() => {
      setEsce(true);
      fineT.current = setTimeout(() => { setMenu(false); setEsce(false); }, 220);
    }, subito ? 0 : 160);
  };

  useEffect(() => {
    let raf = 0;
    const guarda = () => {
      raf = 0;
      const bande = document.querySelectorAll<HTMLElement>(".lp2-scura");
      let scuro = false;
      for (const b of bande) {
        const r = b.getBoundingClientRect();
        if (r.top < 96 && r.bottom > 24) { scuro = true; break; }
      }
      setSuScuro(scuro);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(guarda); };
    guarda();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Cambiando pagina si chiude tutto: un menu rimasto aperto sopra la pagina
  // nuova è il modo più veloce per sembrare rotti.
  useEffect(() => { setMenu(false); setMobile(false); }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    const giu = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) chiudiMega(true);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") chiudiMega(true); };
    document.addEventListener("mousedown", giu);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", giu); document.removeEventListener("keydown", esc); };
  }, [menu]);

  const attiva = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      {/* L'announcement bar: una riga sola, un messaggio solo, un link solo.
          Sta FUORI dalla navwrap — quella è una pill centrata e sticky, e
          l'annuncio dentro ci si impilava di fianco. La banda è piena, scorre
          via con la pagina; la nav resta appiccicata da sola. */}
      <Link className="lp2-annuncio" href="/prezzi">
        <span className="lp2-annuncio-tag">Nuovo</span>
        <span>Traduci un&apos;ad in un&apos;altra lingua tenendo le clip: si ridoppia, non si rigira</span>
        <b>14 giorni di prova →</b>
      </Link>
    <div className={`lp2-navwrap ${suScuro ? "scuro" : ""}`} ref={wrap}>
      <nav className="lp2-nav">
        <Link className="lp2-logo" href="/">◈ Jarvis</Link>

        <div className="lp2-links">
          <div className="sn2-wrap">
            <button type="button" className={`sn2-trig ${attiva("/capacita") ? "on" : ""} ${menu ? "aperto" : ""}`}
              aria-expanded={menu}
              onClick={() => (menu ? chiudiMega(true) : apriMega())}
              onMouseEnter={apriMega} onMouseLeave={() => chiudiMega()}>
              Capacità
              <svg className={`sn2-caret ${menu ? "up" : ""}`} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2 3.4 L5 6.4 L8 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          {VOCI.map((v) => (
            <Link key={v.href} href={v.href} className={attiva(v.href) ? "on" : ""}>{v.label}</Link>
          ))}
        </div>

        <SelettoreLingua />
        <Link className="lp2-cta-nav" href="/accedi">Entra →</Link>

        <button type="button" className="sn2-burger" aria-label="Apri il menu" aria-expanded={mobile}
          onClick={() => setMobile((m) => !m)}>
          {mobile ? "✕" : "☰"}
        </button>
      </nav>

      {/* Il mega-menu: un secondo header staccato sotto la pill, largo quanto
          lei — ancorato alla NAVWRAP, non al bottone (era il motivo dello
          storto: centrato sul trigger, usciva sbilenco). Su hover, con la
          grazia per attraversare il vuoto; il clic resta per chi non passa
          col mouse, Esc e il clic fuori chiudono. */}
      {menu && (
        <div className={`sn2-mega ${esce ? "via" : ""}`} onMouseEnter={apriMega} onMouseLeave={() => chiudiMega()} role="menu" aria-label="Capacità">
          {/* La prima riga vende il risultato, non la funzione: a sinistra
              cosa esce dallo Studio (mini-VSL, UGC, animate…), a destra il
              pilota automatico col proprio Claude. */}
          <div className="sn2-mega-su">
            <div className="sn2-feat">
              <span className="sn2-feat-eti">▶ STUDIO — LA FABBRICA DELLE ADS</span>
              <b className="sn2-feat-tit">Cosa ci fai: ads pronte da pubblicare</b>
              <div className="sn2-feat-usi">
                {([
                  { ic: "🎬", nome: "Mini-VSL e VSL", cosa: "copione lungo sui flow di vendita, b-roll dove serve" },
                  { ic: "👤", nome: "UGC col tuo avatar", cosa: "video reali con la stessa faccia in ogni clip" },
                  { ic: "🧱", nome: "Ads animate", cosa: "claymation, cartoon, il monologo del cattivo" },
                  { ic: "🖼", nome: "Statiche in blocco", cosa: "riferimenti × lingue × varianti, costo dichiarato" },
                  { ic: "🌍", nome: "Stessa ad, altra lingua", cosa: "si ridoppia, non si rigira: un decimo del costo" },
                  { ic: "🎞", nome: "Montaggio pronto", cosa: "editor con tracce, sottotitoli sui tempi veri" },
                ] as const).map((u) => (
                  <Link className="sn2-uso" key={u.nome} href="/capacita/studio" onClick={() => setMenu(false)}>
                    <i>{u.ic}</i>
                    <span><b>{u.nome}</b><em>{u.cosa}</em></span>
                  </Link>
                ))}
              </div>
            </div>
            <Link className="sn2-claude" href="/#claude" onClick={() => setMenu(false)}>
              <span className="sn2-feat-eti">✳ COL TUO CLAUDE, IN AUTOMATICO</span>
              <b className="sn2-feat-tit">Un messaggio, e fa tutto da solo</b>
              <em>
                «Fammi un&apos;ad sul processo ai tre modelli»: dal tuo Claude legge la
                Bibbia del brand, crea il progetto, scrive il copione e avvia scene e
                clip — con gli strumenti veri di Jarvis.
              </em>
              <span className="sn2-claude-cta">Guarda come si collega →</span>
            </Link>
          </div>
          {/* Le altre stanze: una riga piena, senza buchi. */}
          <div className="sn2-mega-giu">
            {CAPACITA.filter((c) => c.slug !== "studio").map((c) => (
              <Link className="sn2-voce" key={c.slug} href={`/capacita/${c.slug}`} onClick={() => setMenu(false)}>
                <span className="sn2-ic">{c.icona}</span>
                <span className="sn2-copy">
                  <b>{c.nome}</b>
                  <em>{c.menu}</em>
                </span>
              </Link>
            ))}
          </div>
          <Link className="sn2-tutte" href="/capacita" onClick={() => setMenu(false)}>Vedile tutte insieme →</Link>
        </div>
      )}

      {mobile && (
        <div className="sn2-mob">
          <span className="sn2-mob-tit">Capacità</span>
          {CAPACITA.map((c) => (
            <Link key={c.slug} href={`/capacita/${c.slug}`}>{c.icona} {c.nome}</Link>
          ))}
          <span className="sn2-mob-tit">Il resto</span>
          {VOCI.map((v) => <Link key={v.href} href={v.href}>{v.label}</Link>)}
          <SelettoreLingua compatto />
          <Link href="/trasparenza">Trasparenza</Link>
          <Link href="/contatti">Contatti</Link>
        </div>
      )}
    </div>
    </>
  );
}
