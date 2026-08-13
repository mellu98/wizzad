import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Skill del marketing pack, incluse nel deploy (public/skills-pack).
const FILES = ["paid-ads", "performance-marketing-analysis", "ad-creative", "text-to-speech", "scrapling"];

function parse(md: string): { name: string; description: string; body: string } {
  const m = md.match(/^---\s*[\r\n]([\s\S]*?)[\r\n]---\s*[\r\n]?/);
  const front = m ? m[1] : "";
  const body = m ? md.slice(m[0].length).trim() : md.trim();
  const name = (front.match(/^name:\s*(.+)$/m)?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
  let desc = (front.match(/^description:\s*(.+)$/m)?.[1] ?? "").trim().replace(/^["']|["']$/g, "");
  if (desc.length > 500) desc = desc.slice(0, 497) + "…";
  return { name, description: desc, body };
}

// POST — importa/aggiorna le skill del pack in hermes_skills.
export async function POST() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const dir = path.join(process.cwd(), "public", "skills-pack");
  const imported: string[] = [];
  const errors: string[] = [];

  for (const f of FILES) {
    try {
      const md = await fs.readFile(path.join(dir, `${f}.md`), "utf8");
      const s = parse(md);
      const name = s.name || f;
      const existing = await supabase.from("hermes_skills").select("version").eq("name", name).maybeSingle();
      if (existing.data) {
        const v = (existing.data as { version: number }).version ?? 1;
        await supabase.from("hermes_skills").update({ description: s.description, body: s.body, version: v + 1, updated_at: new Date().toISOString() }).eq("name", name);
      } else {
        await supabase.from("hermes_skills").insert({ name, description: s.description, body: s.body, version: 1 });
      }
      imported.push(name);
    } catch (e) {
      errors.push(`${f}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "improvement", title: `Skill pack marketing importato (${imported.length})`, body: imported.join(", ") });
  return NextResponse.json({ ok: errors.length === 0, imported, errors });
}
