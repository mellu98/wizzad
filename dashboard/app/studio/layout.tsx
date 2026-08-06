import StudioNav from "@/components/StudioNav";

// Lo shell dello Studio: nessuna sidebar di Jarvis sotto questo ramo.
// Le pagine qui dentro rendono solo il loro contenuto.
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="studio-app">
      <StudioNav />
      <main className="studio-main">{children}</main>
    </div>
  );
}
