"use client";

import { useState } from "react";

// Blocco di codice con copia. Piccolo, ma è la differenza fra "istruzioni"
// e qualcosa che si installa davvero in dieci secondi.
export default function CopyBlock({ code }: { code: string }) {
  const [copiato, setCopiato] = useState(false);

  async function copia() {
    try {
      await navigator.clipboard.writeText(code);
      setCopiato(true);
      setTimeout(() => setCopiato(false), 1600);
    } catch {
      setCopiato(false);
    }
  }

  return (
    <div className="tk-code">
      <button className="tk-code-copy" onClick={copia} type="button">
        {copiato ? "Copiato" : "Copia"}
      </button>
      <pre><code>{code}</code></pre>
    </div>
  );
}
