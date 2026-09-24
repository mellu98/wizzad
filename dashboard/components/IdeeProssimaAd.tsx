import Link from "next/link";
import Scorrimento from "@/components/Scorrimento";
import { AzioneRiadatta, AzioneCopia } from "@/components/IdeeAzioni";
import { angoliDalBanco, angoliDaProporre, adsDaRicreare, cosaPortareVia, origineRiadatta, type AdRif } from "@/lib/studio/idee";
import { nomeRelazione } from "@/lib/studio/reftracker-conti";
import { famiglia } from "@/lib/bibbia/angoli-conti";

// «Idee per la prossima ad», in home.
//
// Due righe a scorrimento: gli angoli più forti della Bibbia (cosa dire) e le
// ads dei concorrenti che reggono da più tempo (cosa funziona già). Quando il
// Brandtracker non ha ancora ads, la seconda riga diventa «i concorrenti da
// guardare», col link alle loro ads attive: la home non resta mai con una
// riga vuota che dice «non c'è niente».
//
// Le regole di scelta sono pure e provate (lib/studio/idee.ts); qui c'è solo
// il disegno.

export type AdHome = AdRif & { marca: string; titolo: string | null; nota: string };
export type ConcorrenteHome = { id: number; nome: string; relazione: string | null; categoria: string | null; library_url: string | null };

export default function IdeeProssimaAd({ banco, ads, concorrenti }: {
  banco: string; ads: AdHome[]; concorrenti: ConcorrenteHome[];
}) {
  const angoli = angoliDaProporre(angoliDalBanco(banco), 6);
  const daRicreare = adsDaRicreare(ads, 14, 8);
  const ordine = ["diretto", "riferimento", "indiretto"];
  const guarda = [...concorrenti]
    .filter((c) => c.library_url)
    .sort((a, b) => ordine.indexOf(a.relazione ?? "") - ordine.indexOf(b.relazione ?? ""))
    .slice(0, 8);

  if (angoli.length === 0 && daRicreare.length === 0 && guarda.length === 0) {
    return (
      <section className="ide-vuoto">
        <b>Idee per la prossima ad</b>
        <span>Compaiono quando la Bibbia ha il banco angoli e il Brandtracker segue qualche concorrente.</span>
        <span className="ide-link"><Link href="/bibbia">Compila la Bibbia →</Link> <Link href="/studio/brandtracker">Aggiungi un concorrente →</Link></span>
      </section>
    );
  }

  return (
    <>
      {angoli.length > 0 && (
        <Scorrimento titolo="Angoli da provare" etichetta="Angoli da provare"
          nota="i più forti del banco angoli della tua Bibbia: la frase è già scritta da ad"
          azione={<Link className="sth-link" href="/bibbia/04-strategia">Tutto il banco →</Link>}>
          {angoli.map((a) => (
            <article role="listitem" key={a.nome} className={`ide-angolo ${a.forte ? "forte" : ""}`}>
              <span className="ide-fam">{a.forte ? "★ " : ""}{famiglia(a.famiglia ?? "")?.nome ?? "Angolo"}</span>
              <b className="ide-nome">{a.nome.toLowerCase().replace(/^./, (c) => c.toUpperCase())}</b>
              <p className="ide-frase">«{a.frase}»</p>
              {a.formato && <span className="ide-meta">Formato: {a.formato}</span>}
              <div className="ide-azioni">
                <Link className="btn primary" href={`/studio/framework?angolo=${encodeURIComponent(a.frase ?? a.nome)}`}>Scrivi l&apos;ad →</Link>
                <AzioneCopia testo={a.frase ?? ""} />
              </div>
            </article>
          ))}
        </Scorrimento>
      )}

      {daRicreare.length > 0 ? (
        <Scorrimento titolo="Ads dei concorrenti da ricreare" etichetta="Ads dei concorrenti da ricreare"
          nota="in ordine di quanto sono provate: chi tiene in aria un'ad per settimane è perché paga"
          azione={<Link className="sth-link" href="/studio/brandtracker">Brandtracker →</Link>}>
          {daRicreare.map((a) => (
            <article role="listitem" key={a.id} className="ide-ad">
              <span className="ide-ad-cop">
                {a.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.url} alt="" loading="lazy" />
                  : <span className="ide-ad-testo">{(a.corpo ?? "").slice(0, 220)}</span>}
                <span className={`ide-giorni ${a.giorni >= 14 && a.attiva ? "prova" : ""}`}>
                  {a.attiva ? `${a.giorni} g in aria` : `spenta dopo ${a.giorni} g`}{a.certa ? "" : " · visti"}
                </span>
              </span>
              <b className="ide-nome">{a.marca}</b>
              <span className="ide-meta">{nomeRelazione(a.relazione ?? "diretto")} · si porta via {cosaPortareVia(a.relazione)}</span>
              <div className="ide-azioni">
                {(a.corpo ?? "").trim()
                  ? <AzioneRiadatta testo={a.corpo ?? ""} origine={origineRiadatta(a.relazione)} />
                  : <Link className="btn" href="/studio/statiche">Rifalla come statica →</Link>}
              </div>
            </article>
          ))}
        </Scorrimento>
      ) : guarda.length > 0 && (
        <Scorrimento titolo="Concorrenti da guardare" etichetta="Concorrenti da guardare"
          nota="apri le loro ads attive; quella che ti piace la incolli nel Brandtracker e la riadatti"
          azione={<Link className="sth-link" href="/studio/brandtracker">Brandtracker →</Link>}>
          {guarda.map((c) => (
            <article role="listitem" key={c.id} className="ide-conc">
              <span className={`ide-rel r-${c.relazione ?? "diretto"}`}>{nomeRelazione(c.relazione ?? "diretto")}</span>
              <b className="ide-nome">{c.nome}</b>
              {c.categoria && <span className="ide-meta">{c.categoria}</span>}
              <span className="ide-meta">Da qui si porta via {cosaPortareVia(c.relazione)}.</span>
              <div className="ide-azioni">
                <a className="btn" href={c.library_url ?? "#"} target="_blank" rel="noopener noreferrer">Ads attive ↗</a>
                <Link className="btn ghost" href="/studio/brandtracker">Incollane una →</Link>
              </div>
            </article>
          ))}
        </Scorrimento>
      )}
    </>
  );
}
