import { CONNECTORS, getSettings, toSafe } from "@/lib/integrations";
import IntegrationCard from "@/components/IntegrationCard";

// La carta della chiave, sulla pagina del connettore.
//
// Prima la chiave si toccava solo da /integrazioni, la pagina generale: chi
// era sulla pagina di KIE a guardare i suoi numeri doveva tornare indietro per
// cambiare la chiave di KIE. La configurazione sta dove sta il monitoraggio —
// stessa carta della pagina generale, stessa rotta, stessa verifica: due form
// diversi per la stessa chiave sarebbero due comportamenti da tenere uguali a
// mano.
//
// Shopify resta fuori: ha la sua carta col giro OAuth, e vive già nella sua
// pagina dedicata.

export default async function ChiaveConnettore({ id }: { id: string }) {
  const def = CONNECTORS.find((d) => d.id === id);
  if (!def || def.id === "shopify") return null;

  let settings;
  try {
    settings = await getSettings();
  } catch {
    return null;
  }
  const safe = toSafe(def, settings[def.id]);

  return (
    <IntegrationCard
      id={def.id}
      name={def.name}
      icon={def.icon}
      accent={def.accent}
      blurb={def.blurb}
      managed={def.managed}
      configured={safe.configured}
      monitor={[]}
      fields={def.fields.map((f, i) => ({
        name: f.name,
        label: f.label,
        secret: f.secret,
        where: f.where,
        placeholder: f.placeholder,
        value: safe.fields[i].value,
        masked: safe.fields[i].masked,
      }))}
      lastCheckAt={safe.lastCheckAt}
      lastCheckOk={safe.lastCheckOk}
      lastCheckDetail={safe.lastCheckDetail}
      backfill={def.id === "meta"}
    />
  );
}
