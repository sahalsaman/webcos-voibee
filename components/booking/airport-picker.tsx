"use client";

import { useEffect, useMemo, useState } from "react";
import { PlaneTakeoff, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { matchAirports, parseAirports, type Airport } from "@/lib/airports";

let airportList: Promise<Airport[]> | null = null;
function loadAirports() {
  airportList ??= portalFlightFetch("/api/storefront/flights/airports").then((response) => response.json()).then((payload) => parseAirports(String(payload?.data?.text || ""))).catch(() => { airportList = null; return []; });
  return airportList;
}

/** "From" picker: the traveller's city / airport (IATA code). */
export function AirportPicker({ value, onChange, placeholder = "Your city or airport" }: { value: string; onChange: (code: string, airport?: Airport) => void; placeholder?: string }) {
  const [airports, setAirports] = useState<Airport[]>([]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { let active = true; void loadAirports().then((list) => { if (active) setAirports(list); }); return () => { active = false; }; }, []);
  const selected = airports.find((airport) => airport.code === value);
  const matches = useMemo(() => matchAirports(airports, query, 8), [airports, query]);

  if (value && !editing) {
    return (
      <div className="flex h-12 items-center justify-between gap-2 rounded-md border bg-white px-3">
        <button type="button" className="flex min-w-0 items-center gap-2 text-left" onClick={() => { setQuery(""); setEditing(true); }}>
          <PlaneTakeoff className="size-4 shrink-0 text-primary" /><span className="truncate"><b>{selected?.city || value}</b> <span className="text-sm text-muted-foreground">{value}</span></span>
        </button>
        <button type="button" aria-label="Clear" onClick={() => onChange("")} className="rounded p-1 text-muted-foreground hover:bg-secondary"><X className="size-4" /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Input autoFocus={editing} value={query} placeholder={airports.length ? placeholder : "Loading cities…"} className="h-12" onFocus={() => setEditing(true)} onBlur={() => window.setTimeout(() => setEditing(false), 150)} onChange={(event) => setQuery(event.target.value)} />
      {editing && matches.length ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border bg-white py-1 shadow-xl">
          {matches.map((airport) => (
            <button key={airport.code} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(airport.code, airport); setEditing(false); setQuery(""); }} className="block w-full px-4 py-2.5 text-left hover:bg-primary/5">
              <b className="block">{airport.city} <span className="text-sm font-semibold text-muted-foreground">{airport.code}</span></b>
              <span className="text-xs text-muted-foreground">{airport.name}{airport.country ? `, ${airport.country}` : ""}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
