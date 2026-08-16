import ClipNav from "@/components/ClipNav";

// Lo shell del Clipping: come lo Studio, niente sidebar di Jarvis sotto
// questo ramo. Si entra e si lavora.
export default function ClippingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="studio-app">
      <ClipNav />
      <main className="studio-main">{children}</main>
    </div>
  );
}
