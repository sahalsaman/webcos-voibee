"use client";

import { useState } from "react";
import { Plane } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Airline logo from its IATA code (same source as the flight results), on a
 * white tile. Shows a plane icon until the logo loads, and if it cannot load.
 */
export function AirlineLogo({ code, name, className, imgClassName }: { code?: string; name?: string; className?: string; imgClassName?: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">(code ? "loading" : "failed");
  return (
    <span className={cn("relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-100 bg-white", className)}>
      {code && state !== "failed" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://images.kiwi.com/airlines/64/${encodeURIComponent(code)}.png`} alt={`${name || code} logo`} className={cn("size-3/5 object-contain", state === "loading" && "opacity-0", imgClassName)} onLoad={() => setState("ready")} onError={() => setState("failed")} />
      ) : null}
      {state !== "ready" ? <Plane className="absolute size-1/3 text-primary" aria-hidden="true" /> : null}
    </span>
  );
}
