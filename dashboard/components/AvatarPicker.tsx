"use client";

// Scegliere un volto guardandolo, non leggendo un nome.
//
// Un menu a tendina con «Marco», «Giulia», «Marco 2» chiede di ricordare a
// memoria quale faccia sta dietro quale nome — e la faccia è la cosa che
// decide l'ad. Le foto qui sono le stesse che entrano in ogni generazione:
// quello che scegli è letteralmente quello che uscirà.
//
// Un avatar senza foto di riferimento resta visibile ma non selezionabile:
// nasconderlo farebbe cercare per mezz'ora un avatar che c'è, mentre il
// problema vero — mancano le foto — non verrebbe mai detto.

export type AvatarScelta = {
  id: number;
  name: string;
  reference_urls?: string[] | null;
};

export default function AvatarPicker({
  avatars, scelto, titolo, nota, onScegli, onChiudi,
}: {
  avatars: AvatarScelta[];
  scelto: number | null;
  titolo: string;
  nota?: string;
  onScegli: (id: number | null) => void;
  onChiudi: () => void;
}) {
  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="an-dlg vp-dlg">
        <div className="an-head">
          <b>👤 {titolo}</b>
          <span className="tk-muted">{nota ?? "il volto lo mettono le sue foto di riferimento"}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label="Chiudi">✕</button>
        </div>
        <div className="vp-grid">
          {avatars.map((a) => {
            const foto = a.reference_urls?.[0];
            return (
              <button key={a.id} type="button" disabled={!foto}
                className={`vp-item ${scelto === a.id ? "sel" : ""}`}
                onClick={() => { onScegli(a.id); onChiudi(); }}>
                {foto
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={foto} alt="" loading="lazy" />
                  : <span className="vp-vuoto">👤</span>}
                <b>{a.name}</b>
                <em>{foto ? "" : "senza foto"}</em>
              </button>
            );
          })}
          {avatars.length === 0 && (
            <p className="tk-muted">Nessun avatar. Se ne crea uno dalla libreria Avatar.</p>
          )}
        </div>
      </div>
    </div>
  );
}
