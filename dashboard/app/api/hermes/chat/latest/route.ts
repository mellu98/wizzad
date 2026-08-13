import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Carica la conversazione più recente + i suoi messaggi, così il dock
// fluttuante mostra ESATTAMENTE la stessa chat della pagina /hermes.
export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const convRes = await supabase
    .from("hermes_conversations")
    .select("id, title")
    .eq("brand", BRAND)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (convRes.error) return NextResponse.json({ ok: false, error: convRes.error.message }, { status: 500 });

  const conv = convRes.data as { id: number; title: string } | null;
  if (!conv) return NextResponse.json({ ok: true, conversation_id: null, title: null, messages: [] });

  const msgsRes = await supabase
    .from("hermes_messages")
    .select("role, content")
    .eq("brand", BRAND)
    .eq("conversation_id", conv.id)
    .order("created_at", { ascending: true })
    .limit(80);
  if (msgsRes.error) return NextResponse.json({ ok: false, error: msgsRes.error.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    conversation_id: conv.id,
    title: conv.title,
    messages: (msgsRes.data as { role: string; content: string }[]) ?? [],
  });
}
