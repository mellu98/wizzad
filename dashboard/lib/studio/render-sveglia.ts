import "server-only";

// La sveglia del worker di render.
//
// Il worker è un workflow di GitHub Actions (`.github/workflows/render-worker.yml`):
// gira a orario come rete, ma un render accodato deve partire ADESSO, non fra
// due ore. Se le due variabili ci sono, l'app manda un `repository_dispatch`
// e il workflow parte entro un minuto; se mancano, resta la rete a orario —
// e la risposta lo dice, così la pagina può dire quanto si aspetta davvero.
//
//   GITHUB_RENDER_REPO   owner/repo del repository che ospita il workflow
//   GITHUB_RENDER_TOKEN  fine-grained PAT con «Contents: read and write»
//
// Nessuno dei due arriva mai al browser.

export type Sveglia = { ok: true; via: "dispatch" } | { ok: false; via: "orario"; motivo: string };

export async function svegliaWorkerRender(): Promise<Sveglia> {
  const repo = (process.env.GITHUB_RENDER_REPO ?? "").trim();
  const token = (process.env.GITHUB_RENDER_TOKEN ?? "").trim();
  if (!repo || !token) {
    return { ok: false, via: "orario", motivo: "GITHUB_RENDER_REPO/GITHUB_RENDER_TOKEN non impostati: parte al prossimo giro a orario" };
  }
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ event_type: "render" }),
      signal: AbortSignal.timeout(8_000),
    });
    // 204 è la risposta giusta: niente corpo.
    if (r.status === 204) return { ok: true, via: "dispatch" };
    return { ok: false, via: "orario", motivo: `GitHub ha risposto ${r.status}: parte al prossimo giro a orario` };
  } catch (e) {
    return { ok: false, via: "orario", motivo: `sveglia non riuscita (${e instanceof Error ? e.message : String(e)}): parte al prossimo giro a orario` };
  }
}
