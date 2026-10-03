"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

// Collegare Claude in tre passi, senza sostituire niente a mano.
//
// La versione precedente ti dava un JSON con IL_TUO_TOKEN da rimpiazzare: è il
// punto dove ci si sbaglia. Qui la chiave viene generata e la configurazione
// esce già completa, pronta da incollare. Poi il bottone «Verifica» chiede al
// server se il collegamento funziona davvero, invece di lasciartelo sperare.

type Key = { id: number; name: string; scopes: string[]; last_used_at: string | null; uses: number; revoked: boolean };

const PERCORSI = [
  { os: "Mac", path: "~/Library/Application Support/Claude/claude_desktop_config.json" },
  { os: "Windows", path: "%APPDATA%\\Claude\\claude_desktop_config.json" },
];

export default function McpConnect({ chiavi, base }: { chiavi: Key[]; base: string }) {
  const router = useRouter();
  const [nome, setNome] = useState("Claude Desktop");
  const [scrittura, setScrittura] = useState(true);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null);
  const [copiato, setCopiato] = useState<string | null>(null);
  const [conAltri, setConAltri] = useState(true);

  async function genera() {
    if (busy) return;
    setBusy("genera"); setMsg(null);
    try {
      const r = await fetch("/api/studio/chiavi", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, scrittura }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error ?? "errore");
      setToken(j.token);
      setMsg({ ok: true, testo: "Chiave creata. La configurazione qui sotto è già completa: copiala." });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, testo: "Non creata: " + (e instanceof Error ? e.message : String(e)) });
    } finally { setBusy(null); }
  }

  async function verifica() {
    if (busy || !token.trim()) return;
    setBusy("verifica"); setMsg(null);
    try {
      const r = await fetch("/api/mcp/verifica", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const j = await leggiJson(r);
      setMsg({ ok: !!j.ok, testo: j.ok ? j.messaggio : j.error });
    } catch (e) {
      setMsg({ ok: false, testo: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(null); }
  }

  async function revoca(id: number) {
    if (!confirm("Revocare questa chiave? Il Claude che la usa perde l'accesso subito.")) return;
    setBusy("revoca");
    await fetch("/api/studio/chiavi", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "revoca", id }),
    });
    router.refresh(); setBusy(null);
  }

  const t = token.trim() || "INCOLLA_QUI_IL_TOKEN";
  const config = conAltri
    ? `{
  "mcpServers": {
    "jarvis": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${base}/api/mcp", "--header", "Authorization: Bearer ${t}"]
    },
    "higgsfield": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mcp.higgsfield.ai/mcp"]
    },
    "elevenlabs": {
      "command": "uvx",
      "args": ["elevenlabs-mcp"],
      "env": { "ELEVENLABS_API_KEY": "LA_TUA_CHIAVE_ELEVENLABS" }
    }
  }
}`
    : `{
  "mcpServers": {
    "jarvis": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${base}/api/mcp", "--header", "Authorization: Bearer ${t}"]
    }
  }
}`;

  async function copia(testo: string, cosa: string) {
    try { await navigator.clipboard.writeText(testo); setCopiato(cosa); setTimeout(() => setCopiato(null), 2500); }
    catch { setMsg({ ok: false, testo: "Copia non riuscita: selezionalo a mano." }); }
  }

  const attive = chiavi.filter((k) => !k.revoked);

  return (
    <div className="mc">
      {/* ── 1 ── */}
      <div className="mc-step">
        <span className="mc-n">1</span>
        <div className="mc-corpo">
          <b>Genera la chiave</b>
          <p>Il token si vede una volta sola. Se lo perdi non si recupera: se ne fa un&apos;altra.</p>
          <div className="mc-riga">
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (es. Claude Desktop)" />
            <label className="mc-check">
              <input type="checkbox" checked={scrittura} onChange={(e) => setScrittura(e.target.checked)} />
              può scrivere
            </label>
            <button className="sb-all" onClick={genera} disabled={busy === "genera"} type="button">
              {busy === "genera" ? "…" : "Genera"}
            </button>
          </div>
          {token && (
            <div className="mc-token">
              <code>{token}</code>
              <button className="tk-btn" type="button" onClick={() => copia(token, "token")}>
                {copiato === "token" ? "✓ copiato" : "Copia il token"}
              </button>
            </div>
          )}
          <p className="mc-nota">
            Senza «può scrivere» gli strumenti di scrittura <b>spariscono</b> da <code>tools/list</code>:
            non è una richiesta rifiutata, è un potere che non esiste. Per la prima chiave lascialo attivo.
          </p>
        </div>
      </div>

      {/* ── 2 ── */}
      <div className="mc-step">
        <span className="mc-n">2</span>
        <div className="mc-corpo">
          <b>Incolla la configurazione in Claude Desktop</b>
          <p>
            Claude → <b>Impostazioni → Sviluppatore → Modifica configurazione</b>. Si apre questo file:
          </p>
          <ul className="mc-percorsi">
            {PERCORSI.map((p) => <li key={p.os}><b>{p.os}</b> <code>{p.path}</code></li>)}
          </ul>
          <label className="mc-check mc-check-sola">
            <input type="checkbox" checked={conAltri} onChange={(e) => setConAltri(e.target.checked)} />
            includi anche Higgsfield ed ElevenLabs
          </label>
          <pre className="mc-pre">{config}</pre>
          <div className="mc-riga">
            <button className="sb-all" type="button" onClick={() => copia(config, "config")}>
              {copiato === "config" ? "✓ copiata" : "Copia la configurazione"}
            </button>
            {!token && <span className="mc-warn">Genera prima la chiave: qui dentro serve il token vero.</span>}
          </div>
          <p className="mc-nota">
            Poi <b>chiudi e riapri Claude</b>: la configurazione si legge all&apos;avvio.
            {conAltri && <> Higgsfield chiede il login al primo uso; ElevenLabs vuole la tua chiave al posto del segnaposto.</>}
          </p>
        </div>
      </div>

      {/* ── 3 ── */}
      <div className="mc-step">
        <span className="mc-n">3</span>
        <div className="mc-corpo">
          <b>Verifica che funzioni</b>
          <p>Controlla il token contro il server, con la stessa chiamata che fa Claude quando si collega.</p>
          <div className="mc-riga">
            <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Incolla qui il token da verificare" />
            <button className="tk-btn" onClick={verifica} disabled={busy === "verifica" || !token.trim()} type="button">
              {busy === "verifica" ? "Verifico…" : "Verifica"}
            </button>
          </div>
          {msg && <div className={`mc-esito ${msg.ok ? "ok" : "ko"}`}>{msg.testo}</div>}
          <p className="mc-nota">
            In Claude, prova con: <i>«chiedi a wizzadd.ai lo stato del business»</i>. Se risponde con numeri
            veri, il giro è chiuso. Se non vede wizzadd.ai, controlla di aver riavviato Claude.
          </p>
        </div>
      </div>

      {chiavi.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table>
            <thead><tr><th>Chiave</th><th>Permessi</th><th>Usata</th><th /></tr></thead>
            <tbody>
              {chiavi.map((k) => (
                <tr key={k.id} className={k.revoked ? "mk-revoked" : ""}>
                  <td>{k.name}</td>
                  <td>{k.scopes?.includes("write") ? "lettura + scrittura" : "sola lettura"}</td>
                  <td>
                    {k.uses > 0
                      ? `${k.uses} volte${k.last_used_at ? ` · ultima ${new Date(k.last_used_at).toLocaleDateString("it-IT")}` : ""}`
                      : "mai — se hai già collegato Claude, qualcosa non torna"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {k.revoked ? <span className="tk-muted">revocata</span> : (
                      <button className="mk-rev" onClick={() => revoca(k.id)} disabled={busy === "revoca"} type="button">Revoca</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {attive.length === 0 && <p className="tk-muted" style={{ marginTop: 10 }}>Nessuna chiave attiva: parti dal passo 1.</p>}
    </div>
  );
}
