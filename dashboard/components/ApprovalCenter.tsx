"use client";

// Centro approvazioni: tutto ciò che l'IA ha prodotto e che aspetta il tuo OK.
// Per ogni proposta mostra INPUT (perché, da chi, dove va a scrivere) e
// OUTPUT (il contenuto esatto che verrà scritto), con approva / scarta.

import { useEffect, useState } from "react";
import Markdown from "@/components/Markdown";
import { leggiJson } from "@/lib/leggi-json";

type Proposal = {
  id: number; section_path: string; section_title: string | null; title: string;
  proposed_content: string; rationale: string | null; source_agent: string | null; created_at: string;
};

export default function ApprovalCenter() {
  const [items, setItems] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [done, setDone] = useState<{ title: string; action: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/hermes/proposals");
      const j = await r.json();
      if (j.ok) {
        const list = j.proposals as Proposal[];
        setItems(list);
        if (list.length > 0 && open === null) setOpen(list[0].id);
      }
    } catch { /* offline */ } finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function decide(p: Proposal, action: "approve" | "reject") {
    setBusy(p.id);
    try {
      const r = await fetch("/api/hermes/proposals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, action }),
      });
      const j = await leggiJson(r);
      if (j.ok) {
        setItems((it) => it.filter((x) => x.id !== p.id));
        setDone({ title: p.title, action: action === "approve" ? "scritta nella Bibbia" : "scartata" });
      } else {
        // Un sì che non si è applicato va detto: la proposta resta qui.
        setDone({ title: p.title, action: `non applicata — ${j.error ?? "errore"}` });
      }
      setTimeout(() => setDone(null), 6000);
    } finally { setBusy(null); }
  }

  if (loading) return <div className="ac-empty">Carico le approvazioni…</div>;

  return (
    <div className="ac">
      {done && (
        <div className="ac-toast">
          <strong>{done.title}</strong> — {done.action}.
        </div>
      )}

      {items.length === 0 ? (
        <div className="ac-empty">
          <div className="ac-empty-ic">✓</div>
          <h3>Niente in attesa della tua approvazione.</h3>
          <p>
            Quando un agente vuole scrivere in una sezione protetta della Bibbia deposita qui la proposta:
            tu vedi cosa vuole scrivere e con un clic la applichi davvero.
          </p>
        </div>
      ) : (
        <>
          <div className="ac-count">{items.length} in attesa della tua decisione</div>
          {items.map((p) => {
            const isOpen = open === p.id;
            return (
              <article className={`ac-card ${isOpen ? "open" : ""}`} key={p.id}>
                <button className="ac-head" onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className="ac-plus">{isOpen ? "−" : "+"}</span>
                  <span className="ac-head-copy">
                    <span className="ac-title">{p.title}</span>
                    <span className="ac-sub">
                      scrive in <code>{p.section_path}</code>
                      {p.source_agent && <> · proposta da <strong>{p.source_agent}</strong></>}
                      {" · "}{new Date(p.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </span>
                  <span className="ac-flag">DA APPROVARE</span>
                </button>

                {isOpen && (
                  <div className="ac-body">
                    <div className="ac-block">
                      <div className="ac-block-h">INPUT · perché lo propone</div>
                      <div className="ac-rationale">{p.rationale || "Nessuna motivazione fornita dall'agente."}</div>
                      <div className="ac-target">
                        Destinazione: <code>{p.section_path}</code>
                        {p.section_title && <span className="ac-target-t"> — {p.section_title}</span>}
                      </div>
                    </div>

                    <div className="ac-block">
                      <div className="ac-block-h">OUTPUT · cosa verrà scritto</div>
                      <Markdown className="ac-content">{p.proposed_content}</Markdown>
                    </div>

                    <div className="ac-actions">
                      <button className="ac-approve" disabled={busy === p.id} onClick={() => decide(p, "approve")}>
                        {busy === p.id ? "Applico…" : "✓ Approva e scrivi in Bibbia"}
                      </button>
                      <button className="ac-reject" disabled={busy === p.id} onClick={() => decide(p, "reject")}>
                        Scarta
                      </button>
                      <span className="ac-note">Approvando, il contenuto viene scritto davvero nella sezione.</span>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
