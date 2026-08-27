"use client";

// La barra del coach: chi sei, il manuale, e come si esce.
//
// Il link al manuale sta QUI e non in fondo a una pagina: è la cosa che si
// apre più spesso, e cercarla è il motivo per cui si smette di aprirla.

import Link from "next/link";
import { useRouter } from "next/navigation";

export default function CoachBarra({ nome }: { nome?: string }) {
  const router = useRouter();
  async function esci() {
    await fetch("/api/auth", { method: "DELETE" });
    router.push("/accedi");
    router.refresh();
  }
  return (
    <header className="kb-barra-ospite">
      <Link href="/coach" className="kb-barra-logo">Delivery</Link>
      <Link href="/procedure" className="co-barra-link">manuale e procedure</Link>
      <Link href="/coach/compensi" className="co-barra-link">compensi</Link>
      {nome && <span className="kb-barra-mail">{nome}</span>}
      <button className="kb-link" type="button" onClick={esci}>esci</button>
    </header>
  );
}
