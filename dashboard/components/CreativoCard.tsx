"use client";

// La card di un'ad o di un avatar, con la sua faccia.
//
// Serve a una cosa che una tabella non fa: far RICONOSCERE la roba prima di
// spostarla. Un nome come «infobusiness ad 1 test — variante — variante» non
// dice niente; il primo fotogramma dice tutto in un colpo d'occhio, e con
// quindici ads di cinque clienti diversi è la differenza fra scegliere e
// indovinare.
//
// La copertina è il frame della PRIMA scena e prende la forma vera dell'ad
// (9:16, 1:1, 16:9): una verticale si riconosce anche dalla sagoma. L'avatar
// prende la sua prima foto di riferimento — quella che entra in ogni
// generazione, cioè il volto che il cliente vedrà davvero.
//
// Il bottone «Sposta» è rosso perché è l'unico dei due che toglie qualcosa a
// qualcuno: la copia lascia l'originale dov'è.

import { useState } from "react";

export type Destinazione = { brand: string; name: string };

export default function CreativoCard({
  titolo, sotto, badge, anteprima, formato, righe, avviso,
  destinazioni, occupato, onCopia, onSposta, pericolo,
}: {
  titolo: string;
  sotto?: string | null;
  /** l'account a cui appartiene: con tutti i tenant insieme è l'informazione chiave */
  badge: string;
  anteprima: string | null;
  /** rapporto d'aspetto della miniatura, es. «9:16» */
  formato?: string;
  /** i numeri che servono a decidere, già formattati */
  righe: { eti: string; val: string; forte?: boolean; brutto?: boolean }[];
  /** quando qualcosa va detto prima di agire (es. avatar senza foto) */
  avviso?: string | null;
  destinazioni: Destinazione[];
  occupato: boolean;
  onCopia: (a: string) => void;
  onSposta: (a: string) => void;
  /** cosa perde l'origine: si legge nella conferma dello spostamento */
  pericolo: string;
}) {
  const [dove, setDove] = useState("");
  const ar = (formato ?? "9:16").replace(":", " / ");

  return (
    <div className="crc">
      <div className="crc-prev" style={{ ["--ar" as string]: ar }}>
        {anteprima
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={anteprima} alt="" loading="lazy" />
          : <span className="crc-vuoto">nessun frame</span>}
        <span className="crc-badge">{badge}</span>
      </div>

      <div className="crc-testo">
        <b title={titolo}>{titolo}</b>
        {sotto && <em title={sotto}>{sotto}</em>}
      </div>

      <div className="crc-righe">
        {righe.map((r) => (
          <span key={r.eti} className={r.brutto ? "brutto" : r.forte ? "forte" : ""}>
            <i>{r.eti}</i>{r.val}
          </span>
        ))}
      </div>

      {avviso && <p className="crc-avviso">{avviso}</p>}

      <div className="crc-azioni">
        <select value={dove} onChange={(e) => setDove(e.target.value)} disabled={occupato}>
          <option value="">dove…</option>
          {destinazioni.map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
        </select>
        <button className="skl-ghost" type="button" disabled={occupato || !dove}
          title="Lascia l'originale dov'è e riusa gli stessi file"
          onClick={() => onCopia(dove)}>
          {occupato ? "…" : "Copia"}
        </button>
        <button className="skl-ghost crv-sposta" type="button" disabled={occupato || !dove}
          title="Cambia padrone: nell'account di origine non ci sarà più"
          onClick={() => {
            const nome = destinazioni.find((d) => d.brand === dove)?.name ?? dove;
            if (!confirm(`Spostare su «${nome}»?\n\n${pericolo}\n\nLa copia invece lascia tutto dov'è.`)) return;
            onSposta(dove);
          }}>
          Sposta
        </button>
      </div>
    </div>
  );
}
