"use client";

// Il modulo d'accesso. Niente di più di quello che serve: due campi, un
// errore vero quando c'è, e la destinazione decisa dal server in base al
// ruolo — il superadmin entra dalla plancia, gli altri dalla panoramica.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function FormAccesso() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  async function entra(e: React.FormEvent) {
    e.preventDefault();
    setAttesa(true);
    setErrore(null);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErrore(j.error ?? "Accesso non riuscito");
        setAttesa(false);
        return;
      }
      // Ricarica piena: ogni pagina server rilegge la sessione nuova.
      window.location.href = j.destinazione ?? "/panoramica";
    } catch (err) {
      setErrore((err as Error).message);
      setAttesa(false);
    }
  }

  return (
    <form className="acc-form" onSubmit={entra}>
      <label>
        <span>Email</span>
        <input type="email" value={email} autoComplete="username" required
          onChange={(e) => setEmail(e.target.value)} placeholder="tu@esempio.it" />
      </label>
      <label>
        <span>Password</span>
        <input type="password" value={password} autoComplete="current-password" required
          onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
      </label>

      {errore && <div className="acc-errore">{errore}</div>}

      <button className="lp2-cta" type="submit" disabled={attesa}>
        {attesa ? "Entro…" : "Entra →"}
      </button>

      <p className="acc-nota">
        L&apos;accesso è per utente e il brand attivo arriva dal tuo account. Se non hai
        ancora un utente, si crea da{" "}
        <code>npx tsx scripts/crea-utente.ts</code> — la password non passa da qui.
      </p>
      <button type="button" className="acc-link" onClick={() => router.push("/")}>
        ← Torna al sito
      </button>
    </form>
  );
}
