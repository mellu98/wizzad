import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import CreativiConsole from "@/components/CreativiConsole";
import { leggiCreativi } from "@/lib/creativi";

export const dynamic = "force-dynamic";

export const metadata = { title: "Creativi — Superadmin" };

// Tutto il creativo della piattaforma in una schermata: ogni ad, ogni avatar,
// ogni Bibbia, di ogni tenant.
//
// È la sola lettura del sistema che attraversa il confine fra tenant di
// proposito, ed è per questo che vive solo qui: le stesse righe, lette da un
// cliente, sarebbero i dati di un altro.

export default async function CreativiPage() {
  const c = await leggiCreativi();

  if (c.errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore: {c.errore}</p></div>
      </div>
    );
  }

  const conClip = c.ads.filter((p) => p.clip > 0).length;
  const conFoto = c.avatars.filter((a) => a.foto > 0).length;
  const bibbiePiene = c.bibbie.filter((b) => b.compilate > 0).length;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Creativi</span>
        </div>
      </div>
      <AdminNav />

      <div className="hm-hero">
        <div className="hm-greet">ads · avatar · bibbie · tutti i tenant</div>
        <h1 className="hm-titolo">Creativi</h1>
        <p className="hm-sub">
          {c.ads.length} ads ({conClip} con clip già generate) · {c.avatars.length} avatar
          ({conFoto} con foto) · {bibbiePiene} Bibbie compilate su {c.bibbie.length}.
          Da qui si copia o si sposta da un account all&apos;altro: la <b>copia</b> lascia
          l&apos;originale e riusa gli stessi file — un frame generato è già stato pagato; lo{" "}
          <b>spostamento</b> cambia padrone, e dopo nell&apos;account di origine non c&apos;è più.
        </p>
      </div>

      <CreativiConsole conti={c.conti} avatars={c.avatars} ads={c.ads} bibbie={c.bibbie} />
    </div>
  );
}
