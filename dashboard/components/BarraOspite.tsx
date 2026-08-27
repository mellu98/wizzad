"use client";

// La barra di chi è stato invitato alle sole procedure.
//
// Fa due cose: dice chi sei e ti fa uscire. Niente switcher di brand, niente
// notifiche, niente crediti — un ospite non ha nessuna di quelle cose, e
// mostrargliele grigie sarebbe raccontargli un software a cui non è entrato.

import { useRouter } from "next/navigation";
import Link from "next/link";

export default function BarraOspite({ email }: { email: string }) {
  const router = useRouter();
  async function esci() {
    await fetch("/api/auth", { method: "DELETE" });
    router.push("/accedi");
    router.refresh();
  }
  return (
    <header className="kb-barra-ospite">
      <Link href="/procedure" className="kb-barra-logo">Procedure</Link>
      <span className="kb-barra-mail">{email}</span>
      <button className="kb-link" type="button" onClick={esci}>esci</button>
    </header>
  );
}
