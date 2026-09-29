#!/usr/bin/env python3
"""
Le colonne che il codice legge e che nel database non esistono.

    python3 scripts/audit-colonne.py

Stampa una query SQL da incollare nell'editor SQL di Supabase: ogni riga che
torna e' una `.select()` che FALLISCE a runtime.

Perche' serve un controllo apposta: TypeScript non guarda dentro le stringhe.
`supabase.from("audit_log").select("created_at")` compila benissimo, passa il
build, e in produzione torna un errore che quasi sempre viene inghiottito da un
`?? null` — cosi' la funzione non esplode: MENTE. Il pannello di salute diceva
«il cron del rubinetto non ha mai girato» perche' la colonna si chiama
`creato_il`, e un pannello che da' l'allarme su una cosa sana e' il modo piu'
rapido di far smettere di guardarlo.

Trovati cosi', in una passata: audit_log.created_at, whop_eventi.created_at,
bibbia_proposals.path.

Stampa anche una seconda query: gli EMBED ambigui. `scene.select("…,
studio_projects(…)")` funziona finche' fra le due tabelle c'e' una relazione
sola; il giorno in cui una migration ne aggiunge una seconda (e' successo con
`studio_projects.spina_scene_id`) PostgREST risponde PGRST201 «ambiguo» invece
dei dati, e un `const { data }` senza controllo dell'errore lo legge come «non
esiste». Sei giorni di «Scena inesistente» su ogni frame, clip e voce. Ogni riga
che torna e' un embed senza `!colonna` fra due tabelle con piu' di una FK.

Limiti dichiarati: si leggono solo le select con colonne scritte a mano (niente
`*`, niente stringhe costruite).
"""

import os, re, sys, collections

RADICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dashboard")
CARTELLE = ("lib", "app", "components")
PATTERN = re.compile(r'\.from\(\s*["\']([a-z_0-9]+)["\']\s*\)\s*\.select\(\s*["\`]([^"\`]+)["\`]', re.S)


EMBED = re.compile(r"(?:[a-z_0-9]+:)?([a-z_0-9]+)\s*(?:!([a-z_0-9]+))?\s*\(")
# `!inner` e `!left` dicono come unire, non QUALE relazione: non disambiguano.
MODI = {"inner", "left"}


def coppie():
    trovate = collections.defaultdict(set)
    embed = set()
    for cartella in CARTELLE:
        for radice, _, file in os.walk(os.path.join(RADICE, cartella)):
            for f in file:
                if not f.endswith((".ts", ".tsx")):
                    continue
                with open(os.path.join(radice, f), encoding="utf-8") as fh:
                    testo = fh.read()
                for m in PATTERN.finditer(testo):
                    tab, sel = m.group(1), m.group(2)
                    for e in EMBED.finditer(sel):
                        if e.group(2) is None or e.group(2) in MODI:
                            embed.add((tab, e.group(1)))
                    if "*" in sel:
                        continue
                    sel = re.sub(r"[a-z_0-9]+\s*(![a-z_]+)?\s*\([^()]*\)", "", sel)
                    for c in sel.split(","):
                        c = c.strip().split(".")[-1]
                        if re.fullmatch(r"[a-z_][a-z_0-9]*", c):
                            trovate[tab].add(c)
    return trovate, embed


def main():
    trovate, embed = coppie()
    if not trovate:
        print("-- nessuna select con colonne esplicite trovata", file=sys.stderr)
        return
    righe = [f"('{t}','{' '.join(sorted(cs))}')" for t, cs in sorted(trovate.items())]
    print("with u0(t,cs) as (values\n" + ",\n".join(righe) + "\n), u as (select t, unnest(string_to_array(cs,' ')) c from u0)")
    print("""select u.t tabella, u.c colonna,
 case when not exists (select 1 from information_schema.tables where table_schema='public' and table_name=u.t)
 then 'TABELLA INESISTENTE' else 'COLONNA INESISTENTE' end problema
from u where not exists (select 1 from information_schema.columns
 where table_schema='public' and table_name=u.t and column_name=u.c) order by 1,2;""")
    print(f"-- {sum(len(c) for c in trovate.values())} colonne su {len(trovate)} tabelle", file=sys.stderr)
    if embed:
        righe = ",\n".join(f"('{a}','{b}')" for a, b in sorted(embed))
        print(f"\n-- embed senza indicazione della relazione: ogni riga e' un PGRST201\nwith e(da,a) as (values\n{righe}\n)")
        print("""select e.da, e.a, count(*) relazioni, string_agg(c.conname, ', ') vincoli from e
join pg_constraint c on c.contype='f' and c.connamespace='public'::regnamespace
 and ((c.conrelid::regclass::text=e.da and c.confrelid::regclass::text=e.a)
   or (c.conrelid::regclass::text=e.a and c.confrelid::regclass::text=e.da))
group by 1,2 having count(*)>1 order by 1,2;""")
        print(f"-- {len(embed)} embed senza indicazione", file=sys.stderr)


if __name__ == "__main__":
    main()
