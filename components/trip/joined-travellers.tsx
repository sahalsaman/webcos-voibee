"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { sessionFetch } from "@/lib/portal-api-client";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

type TravellerPreview = { count: number; avatars: Array<{ name: string; image?: string; confirmed?: boolean }> };

/**
 * Who already joined a shared departure, as an overlapping avatar stack with a
 * status dot (green = booking confirmed, grey = awaiting confirmation) and a
 * "+N" bubble. Shown only to signed-in travellers; renders nothing otherwise.
 */
export function JoinedTravellers({ tripId, compact = false, variant }: { tripId: string; compact?: boolean; variant?: "card" | "panel" }) {
  const { status } = useSession();
  const [preview, setPreview] = useState<TravellerPreview | null>(null);
  const kind = variant ?? (compact ? "card" : "panel");

  useEffect(() => {
    if (status !== "authenticated") return;
    let mounted = true;
    sessionFetch(`/api/storefront/group-trips/${encodeURIComponent(tripId)}/travellers`)
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (mounted && payload?.success && payload.data?.count > 0) setPreview(payload.data);
      })
      .catch(() => undefined);
    return () => { mounted = false; };
  }, [status, tripId]);

  if (status !== "authenticated" || !preview) return null;

  const size = kind === "card" ? 30 : 44;
  const shown = preview.avatars.slice(0, 5);
  const more = Math.max(0, preview.count - shown.length);
  const label = `${preview.count} ${preview.count === 1 ? "traveller has" : "travellers have"} joined`;

  const stack = (
    <div className={cn("flex items-center", kind === "card" ? "-space-x-2" : "-space-x-3")} aria-hidden="true">
      {shown.map((traveller, index) => (
        <span key={`${traveller.name}-${index}`} className="relative rounded-full  p-[2px] " style={{ zIndex: shown.length - index + 1 }} title={`${traveller.name} · ${traveller.confirmed ? "Confirmed" : "Awaiting confirmation"}`}>
          <Avatar src={traveller.image} name={traveller.name} size={size} />
          {/* <span className={cn("absolute bottom-0 left-0 rounded-full ring-2 ring-white", kind === "card" ? "size-2.5" : "size-3.5", traveller.confirmed ? "bg-emerald-500" : "bg-slate-300")} /> */}
        </span>
      ))}
      {more > 0 ? (
        <span className="relative flex items-center justify-center rounded-full p-[2px] " style={{ zIndex: 0 }}>
          <span className={cn("flex items-center justify-center rounded-full bg-slate-500 font-bold text-white", kind === "card" ? "text-[11px]" : "text-sm")} style={{ width: size, height: size }}>+{more}</span>
        </span>
      ) : null}
    </div>
  );

  if (kind === "card") {
    return <div className="flex items-center gap-2" aria-label={label}>{stack}<p className="text-xs font-semibold text-slate-600"><span className="font-bold text-primary">{preview.count}</span> joined</p></div>;
  }

  return (
    <div className="flex flex-wrap items-center gap-3 py-3" aria-label={label}>
      {stack}
      <div>
        <p className="text-sm font-bold text-slate-800"><span className="text-primary">{preview.count}</span> {preview.count === 1 ? "traveller has" : "travellers have"} already joined</p>
        <p className="text-xs text-slate-500">Travel buddies on this departure</p>
      </div>
    </div>
  );
}
