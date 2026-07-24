"use client";

// Area di lavoro di Hermes: la chat vive sullo sfondo a tutta altezza, con una
// barra in alto. Storico chat e pannello di controllo sono due colonne a
// scomparsa, richiamabili dalle icone nella barra. Lo stato resta salvato.

import { useEffect, useState, type ReactNode } from "react";

const LS_LEFT = "hermes.ws.left.v1";
const LS_RIGHT = "hermes.ws.right.v1";

export default function HermesWorkspace({
  topbar, chat, chats, controls,
}: {
  topbar: ReactNode; chat: ReactNode; chats: ReactNode; controls: ReactNode;
}) {
  const [showChats, setShowChats] = useState(false);
  const [showControls, setShowControls] = useState(false);

  useEffect(() => {
    setShowChats(localStorage.getItem(LS_LEFT) === "1");
    setShowControls(localStorage.getItem(LS_RIGHT) === "1");
  }, []);

  const toggleChats = () =>
    setShowChats((v) => { localStorage.setItem(LS_LEFT, v ? "0" : "1"); return !v; });
  const toggleControls = () =>
    setShowControls((v) => { localStorage.setItem(LS_RIGHT, v ? "0" : "1"); return !v; });

  return (
    <div className={`ws ${showChats ? "with-chats" : ""} ${showControls ? "with-controls" : ""}`}>
      {/* barra in alto: sempre visibile, con i due interruttori */}
      <header className="ws-bar">
        <button className={`ws-icon ${showChats ? "on" : ""}`} onClick={toggleChats}
          title={showChats ? "Nascondi le chat" : "Mostra le chat"} aria-pressed={showChats}>
          <span className="ws-icon-glyph">▤</span>
          <span className="ws-icon-label">Chat</span>
        </button>

        <span className="ws-bar-title">Hermes</span>
        <div className="ws-bar-mid">{topbar}</div>
        <span className="ws-bar-spacer" />

        <button className={`ws-icon ${showControls ? "on" : ""}`} onClick={toggleControls}
          title={showControls ? "Chiudi il pannello" : "Apri il pannello di controllo"} aria-pressed={showControls}>
          <span className="ws-icon-label">Controllo</span>
          <span className="ws-icon-glyph">{showControls ? "⇥" : "⇤"}</span>
        </button>
      </header>

      <div className="ws-body">
        {/* storico chat: colonna a scomparsa a sinistra */}
        {showChats && (
          <aside className="ws-left">
            {chats}
          </aside>
        )}

        {/* la chat: nessuna card, vive sullo sfondo e prende tutta l'altezza */}
        <section className="ws-chat">{chat}</section>

        {/* pannello di controllo: colonna a scomparsa a destra */}
        {showControls && (
          <aside className="ws-right">
            <div className="ws-right-inner">{controls}</div>
          </aside>
        )}
      </div>
    </div>
  );
}
