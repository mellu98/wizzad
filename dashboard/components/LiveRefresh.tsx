"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function LiveRefresh({ intervalMs = 15000 }: { intervalMs?: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  useEffect(() => {
    setLastUpdate(new Date());

    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      startTransition(() => {
        router.refresh();
        setLastUpdate(new Date());
      });
    };

    const id = window.setInterval(refresh, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, router]);

  return (
    <span className="update-chip" title="Aggiornamento automatico da Supabase">
      <span className="dot" />
      {pending
        ? "Aggiornamento…"
        : lastUpdate
          ? `Live · ${lastUpdate.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
          : "Live"}
    </span>
  );
}
