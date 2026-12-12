"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-renders the server page every 15 s (up to 5 minutes) while flight tickets are still being issued. */
export function RefreshWhilePending({ pending }: { pending: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    let runs = 0;
    const timer = window.setInterval(() => { runs += 1; if (runs > 20) window.clearInterval(timer); else router.refresh(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [pending, router]);
  return null;
}
