// Mapping Shopify → schema `orders`, condiviso dallo script di backfill.
// Funzioni pure (nessuna dipendenza): la stessa logica è replicata nella
// Edge Function shopify-webhook (Deno) per mantenerle coerenti.

export type OrderItem = { sku: string | null; qty: number; price: number };

// Determina il canale dal gateway di pagamento.
// COD/contrassegno → 'cod', tutto il resto → 'card'.
export function detectChannel(
  gatewayNames: string[] = [],
  gateway = ""
): "card" | "cod" {
  const hay = [...gatewayNames, gateway].join(" ").toLowerCase();
  if (/cash on delivery|contrassegno|\bcod\b|manual/.test(hay)) return "cod";
  return "card";
}

// Estrae l'ID numerico sia da un id REST (12345) sia da un GID GraphQL
// (gid://shopify/Order/12345), così webhook e backfill usano la STESSA chiave.
export function numericId(id: string | number): string {
  const s = String(id);
  const m = s.match(/(\d+)\s*$/);
  return m ? m[1] : s;
}
