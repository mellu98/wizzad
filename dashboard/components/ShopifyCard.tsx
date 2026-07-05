"use client";

import { useState } from "react";

export type ShopifyCardProps = {
  accent: string;
  monitor: { k: string; v: string }[];
  mode: "legacy" | "oauth";
  domain: string;
  clientId: string;
  adminTokenMasked: string;
  clientSecretMasked: string;
  hasToken: boolean;
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckDetail: string | null;
  oauthNotice?: string | null;
};

export default function ShopifyCard(props: ShopifyCardProps) {
  const [mode, setMode] = useState<"legacy" | "oauth">(props.mode);
  const [domain, setDomain] = useState(props.domain);
  const [clientId, setClientId] = useState(props.clientId);
  const [adminToken, setAdminToken] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const [busy, setBusy] = useState<"" | "save" | "verify">("");
  const [saveMsg, setSaveMsg] = useState<string | null>(
    props.oauthNotice ?? null
  );
  const [verifyRes, setVerifyRes] = useState<{ ok: boolean; detail: string } | null>(
    props.lastCheckOk === null
      ? null
      : { ok: props.lastCheckOk, detail: props.lastCheckDetail ?? "" }
  );
  const [lastAt, setLastAt] = useState(props.lastCheckAt);
  const [hasToken, setHasToken] = useState(props.hasToken);

  // validazione client-side: shpss_ nel campo Admin token
  const adminTokenError =
    mode === "legacy" && adminToken.startsWith("shpss_")
      ? "Questo è un Client Secret, non un Admin API token. Usa la modalità Client ID + Secret."
      : null;

  const configured = mode === "legacy" ? hasToken : Boolean(clientId);

  const statusClass = verifyRes ? (verifyRes.ok ? "ok" : "ko") : "idle";
  const statusText = verifyRes
    ? verifyRes.ok
      ? "Attivo"
      : "Errore"
    : configured
      ? "Configurato"
      : "Da configurare";

  async function save() {
    if (adminTokenError) {
      setSaveMsg("✕ " + adminTokenError);
      return;
    }
    setBusy("save");
    try {
      const secrets: Record<string, string> = {};
      const config: Record<string, string> = { mode, domain: domain.trim() };
      if (mode === "legacy") {
        if (adminToken.trim()) secrets.admin_token = adminToken.trim();
      } else {
        config.client_id = clientId.trim();
        if (clientSecret.trim()) secrets.client_secret = clientSecret.trim();
      }
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", connector: "shopify", secrets, config }),
      });
      const json = await res.json();
      if (json.ok) {
        setSaveMsg(
          mode === "oauth"
            ? "Salvato. Premi «Connetti Shopify» per autorizzare l'app."
            : "Salvato. Premi «Verifica connessione» per testare."
        );
        if (mode === "legacy" && adminToken.trim()) setHasToken(true);
        setAdminToken("");
        setClientSecret("");
      } else {
        setSaveMsg("✕ " + (json.error ?? "Errore nel salvataggio"));
      }
    } catch (e) {
      setSaveMsg("✕ " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy("");
    }
  }

  async function verify() {
    setBusy("verify");
    setSaveMsg(null);
    try {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", connector: "shopify" }),
      });
      const json = await res.json();
      setVerifyRes({ ok: !!json.ok, detail: json.detail ?? json.error ?? "—" });
      setLastAt(new Date().toISOString());
    } catch (e) {
      setVerifyRes({ ok: false, detail: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="int-card" style={{ ["--int-accent" as string]: props.accent }}>
      <div className="int-head">
        <span className="ico">🛍</span>
        <div className="t">
          <div className="nm">Shopify</div>
          <div className="bl">Ordini in tempo reale (webhook) + backfill via Admin API.</div>
        </div>
        <span className={`status-pill ${statusClass}`}>
          <span className="d" />
          {statusText}
        </span>
      </div>

      {props.monitor.length > 0 && (
        <div className="int-monitor">
          {props.monitor.map((m) => (
            <div className="m" key={m.k}>
              <div className="k">{m.k}</div>
              <div className="v">{m.v}</div>
            </div>
          ))}
        </div>
      )}

      {/* selettore modalità */}
      <div className="int-field">
        <label>Modalità integrazione</label>
        <div className="seg">
          <button
            type="button"
            className={mode === "legacy" ? "on" : ""}
            onClick={() => setMode("legacy")}
          >
            Token Admin API legacy
          </button>
          <button
            type="button"
            className={mode === "oauth" ? "on" : ""}
            onClick={() => setMode("oauth")}
          >
            Client ID + Secret (Dev Dashboard)
          </button>
        </div>
      </div>

      <div className="int-field">
        <label>Store domain (.myshopify.com)</label>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="onyxsleepwell.myshopify.com"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        />
      </div>

      {mode === "legacy" ? (
        <div className="int-field">
          <label>
            Admin API token
            {props.adminTokenMasked ? (
              <span style={{ color: "var(--ink-muted)" }}> · attuale {props.adminTokenMasked}</span>
            ) : null}
          </label>
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder={props.adminTokenMasked ? "Lascia vuoto per non cambiare" : "shpat_…"}
            value={adminToken}
            onChange={(e) => setAdminToken(e.target.value)}
            style={adminTokenError ? { borderColor: "var(--bad)" } : undefined}
          />
          {adminTokenError && (
            <div style={{ color: "var(--bad)", fontSize: 12, marginTop: 5 }}>
              {adminTokenError}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="int-field">
            <label>
              Client ID
              {props.clientId ? null : (
                <span style={{ color: "var(--ink-muted)" }}> · da Dev Dashboard</span>
              )}
            </label>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="808e894b…"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            />
          </div>
          <div className="int-field">
            <label>
              Client Secret
              {props.clientSecretMasked ? (
                <span style={{ color: "var(--ink-muted)" }}> · attuale {props.clientSecretMasked}</span>
              ) : null}
            </label>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder={props.clientSecretMasked ? "Lascia vuoto per non cambiare" : "shpss_…"}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
            />
          </div>
          <p style={{ fontSize: 11.5, color: "var(--ink-muted)", margin: "0 0 6px" }}>
            Il Client Secret non è un token: serve solo lato server per ottenere
            l&apos;access token via OAuth. Dopo «Salva», premi «Connetti Shopify».
          </p>
        </>
      )}

      <div className="int-actions">
        <button className="btn primary" disabled={busy !== ""} onClick={save}>
          {busy === "save" ? "Salvo…" : "Salva"}
        </button>
        {mode === "oauth" && (
          <a className="btn" href="/api/shopify/oauth/start">
            {hasToken ? "Riconnetti Shopify" : "Connetti Shopify"}
          </a>
        )}
        <button className="btn" disabled={busy !== ""} onClick={verify}>
          {busy === "verify" ? "Verifico…" : "Verifica connessione"}
        </button>
      </div>

      {saveMsg && (
        <div className={`int-result ${saveMsg.startsWith("✕") ? "ko" : "ok"}`}>
          {saveMsg.startsWith("✕") ? "" : "✓ "}
          {saveMsg}
        </div>
      )}

      {verifyRes && (
        <div className={`int-result ${verifyRes.ok ? "ok" : "ko"}`}>
          {verifyRes.ok ? "✓ " : "✕ "}
          {verifyRes.detail}
        </div>
      )}

      {lastAt && (
        <div className="int-check-time">
          Ultimo controllo:{" "}
          {new Date(lastAt).toLocaleString("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      )}
    </div>
  );
}
