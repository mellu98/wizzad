"use client";

// Chi entra in questo spazio.
//
// Il pannello dice tre cose, e la terza è quella che serve davvero: chi è
// dentro, con che ruolo, e **quante pagine ha letto**. Senza l'ultima, un
// invito è una speranza — con, è una cosa che si verifica.
//
// La frase sul confine sta scritta in pagina e non solo nel codice: chi
// invita un fornitore ai documenti aziendali deve sapere cosa sta aprendo
// senza doverlo dedurre.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Invito = {
  email: string;
  ruolo: "lettore" | "redattore";
  nota: string | null;
  invitato_il: string;
  invitato_da: string | null;
  lette: number;
};

type Credenziali = { email: string; password?: string; nota?: string };

export default function ProcedureInviti({ spazio, nome, iniziali }: {
  spazio: string; nome: string; iniziali: Invito[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [ruolo, setRuolo] = useState<"lettore" | "redattore">("lettore");
  const [nota, setNota] = useState("");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [cred, setCred] = useState<Credenziali | null>(null);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, ...payload }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return null; }
      router.refresh();
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(false); }
  }

  async function invita(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !email.includes("@")) return;
    const j = await post({ azione: "invita", email: email.trim(), ruolo, nota: nota.trim() });
    if (!j) return;
    // La password si vede UNA volta: non è salvata da nessuna parte, e
    // ricaricando la pagina non torna.
    if (j.posto === "creato") {
      setCred({ email: String(j.email ?? email.trim()), password: j.password as string | undefined, nota: j.nota as string | undefined });
    }
    setEmail(""); setNota("");
  }

  async function revoca(chi: string) {
    if (!confirm(`Togliere l'accesso di ${chi} a «${nome}»?`)) return;
    await post({ azione: "revoca", email: chi });
  }

  return (
    <div className="kb-inviti">
      <div className="kb-inviti-h">
        <h3>Chi entra qui</h3>
        <p>
          Un invito vale <b>per questo spazio</b>: chi entra vede queste procedure e
          nient&apos;altro — non i numeri, non lo Studio, non gli altri spazi.
        </p>
      </div>

      {/* Le credenziali generate: qui e ora, poi spariscono. */}
      {cred && (
        <div className="kb-cred">
          <b>Accesso creato.</b>
          <p>
            <code>{cred.email}</code>
            {cred.password && <> · password <code>{cred.password}</code></>}
          </p>
          <p className="tk-muted">
            {cred.password
              ? "Si vede una volta sola: copiala e mandagliela adesso."
              : cred.nota}
          </p>
          <button className="kb-link" type="button" onClick={() => setCred(null)}>ho copiato</button>
        </div>
      )}

      {iniziali.length > 0 && (
        <ul className="kb-lista">
          {iniziali.map((i) => (
            <li key={i.email}>
              <span className="kb-lista-e">{i.email}</span>
              <span className={`kb-tag ${i.ruolo}`}>{i.ruolo}</span>
              <span className="kb-lista-n">
                {i.lette > 0 ? `${i.lette} ${i.lette === 1 ? "pagina letta" : "pagine lette"}` : "non ha ancora letto"}
              </span>
              {i.nota && <span className="kb-lista-nota">{i.nota}</span>}
              <button className="kb-link rosso" type="button" disabled={busy} onClick={() => revoca(i.email)}>
                revoca
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="kb-invita" onSubmit={invita}>
        <input
          className="kb-invita-mail" type="email" value={email} placeholder="email@azienda.it"
          onChange={(e) => setEmail(e.target.value)}
        />
        <select value={ruolo} onChange={(e) => setRuolo(e.target.value as "lettore" | "redattore")}>
          <option value="lettore">legge</option>
          <option value="redattore">legge e scrive</option>
        </select>
        <input
          className="kb-invita-nota" value={nota} placeholder="Chi è (facoltativo)"
          onChange={(e) => setNota(e.target.value)}
        />
        <button className="tk-btn" type="submit" disabled={busy || !email.includes("@")}>
          {busy ? "…" : "invita"}
        </button>
      </form>

      {errore && <div className="mk-errore">{errore}</div>}
    </div>
  );
}
