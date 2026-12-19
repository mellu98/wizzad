import "./wizzad.css";
import Menu from "@/components/wizzad/Menu";
import Barra from "@/components/wizzad/Barra";
import AvvisoChiavi from "@/components/wizzad/AvvisoChiavi";
import { testata, chiaviMancanti } from "@/lib/wizzad/dati";

export const dynamic = "force-dynamic";

export const metadata = { title: "wizzad.ai" };

// Il guscio di wizzad.ai: menu a sinistra, barra in alto, la pagina nel mezzo.
export default async function WizzadLayout({ children }: { children: React.ReactNode }) {
  const [t, manca] = await Promise.all([testata(), chiaviMancanti()]);
  return (
    <div className="wz">
      <Menu />
      <div className="wz-col">
        <Barra t={t} />
        <AvvisoChiavi manca={manca} />
        <main className="wz-main">{children}</main>
      </div>
    </div>
  );
}
