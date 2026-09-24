// Il conto di `sostituisci-scene.ts`, separato perché si possa provare.
//
// File PURO — prove in `scripts/prova-sostituisci.ts`.

/**
 * Di quanto spostare le scene nuove perché nascano accanto alle vecchie
 * senza toccare l'indice unico `(project_id, idx)`.
 *
 * Zero quando non c'è niente da scavalcare: un progetto vuoto non paga il
 * riordino. Altrimenti le nuove finiscono oltre il massimo fra le vecchie
 * E fra le loro stesse destinazioni: se si fermassero appena sopra le
 * vecchie, riportandole al loro posto una potrebbe atterrare sull'indice
 * che un'altra nuova occupa ancora.
 */
export function offsetSostituzione(idxVecchi: number[], idxNuovi: number[]): number {
  if (idxVecchi.length === 0) return 0;
  const alto = Math.max(0, ...idxVecchi, ...idxNuovi);
  return alto + 1000;
}
