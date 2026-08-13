import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// I domini autorizzati del tracking: l'ancora che lega gli eventi allo store.
// Protetta dal Basic Auth come il resto dell'app (non è nei PUBBLICI).

const pulisci = (d: string) => {
  try { return new URL(d.includes("://") ? d : `https://${d}`).hostname.replace(/^www\./, ""); }
  catch { return ""; }
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { azione?: "aggiungi" | "rimuovi"; dominio?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const dominio = pulisci(body.dominio ?? "");
  if (!dominio || !dominio.includes(".")) {
    return NextResponse.json({ ok: false, error: "Dominio non valido: serve l'host del negozio, es. tuonegozio.com" }, { status: 400 });
  }

  const supabase = getServerSupabase();
  const { data } = await supabase.from("accounts").select("id, allowed_domains").eq("brand", BRAND).maybeSingle();
  const acc = data as { id: number; allowed_domains: string[] } | null;
  if (!acc) return NextResponse.json({ ok: false, error: "Account inesistente" }, { status: 404 });

  const attuali = new Set(acc.allowed_domains ?? []);
  if (body.azione === "rimuovi") attuali.delete(dominio); else attuali.add(dominio);

  const { error } = await supabase.from("accounts")
    .update({ allowed_domains: [...attuali], updated_at: new Date().toISOString() }).eq("id", acc.id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const check = await supabase.from("accounts").select("allowed_domains").eq("id", acc.id).maybeSingle();
  return NextResponse.json({ ok: true, domini: (check.data as { allowed_domains: string[] } | null)?.allowed_domains ?? [] });
}
