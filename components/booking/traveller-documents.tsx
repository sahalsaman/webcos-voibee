"use client";

import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileText, ImagePlus, Plane, RefreshCw, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type DocKind = "visa" | "permit";
export type PackageTraveller = { label: string; type: "ADT" | "CHD" | "INF" };
/** Per traveller: true = already has the visa/permit, false = needs it (uploads documents), undefined = not answered. */
export type TravellerAnswers = Record<number, Partial<Record<DocKind, boolean>>>;

/** "Adult 1", "Adult 2", "Child 1", "Infant 1" … from the package traveller counts. */
export function packageTravellers(counts: { adults: number; childrenWithBed: number; childrenWithoutBed: number; infants: number }): PackageTraveller[] {
  const children = counts.childrenWithBed + counts.childrenWithoutBed;
  return [
    ...Array.from({ length: counts.adults }, (_, index) => ({ label: `Adult ${index + 1}`, type: "ADT" as const })),
    ...Array.from({ length: children }, (_, index) => ({ label: `Child ${index + 1}`, type: "CHD" as const })),
    ...Array.from({ length: counts.infants }, (_, index) => ({ label: `Infant ${index + 1}`, type: "INF" as const })),
  ];
}

export const documentKey = (kind: DocKind, index: number, label: string) => `${kind}:${index}:${label}`;

type KindConfig = { kind: DocKind; documents: string[]; note?: string };

/** One required document as a square tile: tap or drop to upload, preview once chosen. */
function DocumentTile({ label, file, onFile }: { label: string; file?: File; onFile: (file?: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const preview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const pick = (chosen?: File) => {
    if (!chosen) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(chosen.type)) return void toast.error("Use a PDF, JPG or PNG file.");
    if (chosen.size > 5 * 1024 * 1024) return void toast.error("The file must be smaller than 5 MB.");
    onFile(chosen);
  };
  return (
    <div className="w-full">
      <label
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); pick(event.dataTransfer.files?.[0]); }}
        className={cn("group relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 text-center transition",
          file ? "border-emerald-500 bg-emerald-50" : dragging ? "border-primary bg-primary/10" : "border-dashed border-slate-300 bg-white hover:border-primary hover:bg-primary/5")}
      >
        <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
        {file ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
            {preview ? <img src={preview} alt={label} className="absolute inset-0 size-full object-cover" /> : <FileText className="size-10 text-emerald-600" />}
            <span className="absolute right-2 top-2 rounded-full bg-white p-0.5 shadow"><CheckCircle2 className="size-5 text-emerald-600" /></span>
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-950/65 px-2 py-1.5 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100"><RefreshCw className="size-3" />Replace</span>
          </>
        ) : (
          <>
            <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary"><ImagePlus className="size-5" /></span>
            <span className="mt-2 px-2 text-xs font-semibold text-slate-700">Tap to upload</span>
            <span className="px-2 text-[11px] text-slate-400">or drop a file</span>
          </>
        )}
      </label>
      <div className="mt-1.5 flex items-start justify-between gap-1">
        <p className="min-w-0 text-xs font-semibold leading-tight text-slate-800">{label} <span className="text-destructive">*</span>{file ? <span className="block truncate font-normal text-slate-500">{file.name}</span> : null}</p>
        {file ? <button type="button" aria-label={`Remove ${label}`} onClick={() => onFile(undefined)} className="shrink-0 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="size-3.5" /></button> : null}
      </div>
    </div>
  );
}

/** Documents asked from a foreign national without an Indian visa on a domestic (India) package. */
export const INDIA_VISA_DOCUMENTS = ["Passport copy", "Passport-size photo"];

/**
 * Citizenship / visa / permit for the whole group.
 * One question first: "All travellers are citizens or hold a valid visa/permit".
 * Yes → nothing else. No → a table, one row per traveller (Adult 1, Child 1,
 * Infant 1 …): name, "has citizenship / visa / permit" checkbox and, when that
 * is unticked, the required document uploads. Any unticked row turns the
 * booking into a request (the team contacts the customer, no payment now).
 * answers[index][kind] === false means "needs it".
 */
export function TravellerDocuments({ country, domestic, kinds, travellers, allHave, onAllHave, names, onName, answers, onRowHas, files, onFile }: {
  country: string;
  domestic: boolean;
  kinds: KindConfig[];
  travellers: PackageTraveller[];
  allHave: boolean;
  onAllHave: (value: boolean) => void;
  names: Record<number, string>;
  onName: (index: number, name: string) => void;
  answers: TravellerAnswers;
  onRowHas: (index: number, has: boolean) => void;
  files: Record<string, File>;
  onFile: (key: string, file?: File) => void;
}) {
  const what = domestic ? "Indian citizens or hold a valid Indian visa" : `citizens of ${country} or hold a valid ${kinds.map((item) => item.kind).join(" / ")} for ${country}`;
  const rowHas = (index: number) => kinds.every(({ kind }) => answers[index]?.[kind] !== false);
  const kindLabel = (type: PackageTraveller["type"]) => (type === "ADT" ? "Adult" : type === "CHD" ? "Child" : "Infant");
  return (
    <div className="space-y-4">
      <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition", allHave ? "border-emerald-300 bg-emerald-50/60" : "border-slate-200 bg-white")}>
        <input type="checkbox" checked={allHave} onChange={(event) => onAllHave(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>
          <span className="block font-semibold">All travellers are {what}{kinds.some((item) => item.kind === "permit") && domestic ? " (and the required permit)" : ""}.</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{allHave ? "Nothing to upload." : "Untick if anyone still needs one; fill in the table below and our team will arrange it."}</span>
        </span>
      </label>
      {kinds.map(({ kind, note }) => note && !allHave ? <p key={kind} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{note}</p> : null)}

      {!allHave ? (
        <div className="overflow-hidden rounded-2xl border bg-white">
          <div className="hidden grid-cols-[90px_minmax(0,1fr)_170px_minmax(0,1.6fr)] gap-4 border-b bg-secondary/40 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 md:grid">
            <span>Traveller</span><span>Name</span><span>Citizenship / visa / permit</span><span>Documents</span>
          </div>
          <div className="divide-y">
            {travellers.map((traveller, index) => {
              const has = rowHas(index);
              const missing = kinds.reduce((count, { kind, documents }) => count + (answers[index]?.[kind] === false ? documents.filter((document) => !files[documentKey(kind, index, document)]).length : 0), 0);
              return (
                <div key={traveller.label} className="grid gap-3 px-4 py-3 md:grid-cols-[90px_minmax(0,1fr)_170px_minmax(0,1.6fr)] md:items-start md:gap-4">
                  <div className="flex items-center gap-2 pt-2 font-semibold"><span className="grid size-7 place-items-center rounded-full bg-primary/10 text-xs text-primary">{index + 1}</span>{kindLabel(traveller.type)}</div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500 md:sr-only">Name of {traveller.label}</label>
                    <input value={names[index] ?? ""} onChange={(event) => onName(index, event.target.value)} placeholder={`${traveller.label} full name`} maxLength={80} className="h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 pt-2 text-sm">
                    <input type="checkbox" checked={has} onChange={(event) => onRowHas(index, event.target.checked)} className="size-4 accent-primary" />
                    {has ? <span className="font-medium text-emerald-700">Has it</span> : <span className="font-medium text-amber-700">Needs it</span>}
                  </label>
                  <div>
                    {has ? <p className="pt-2 text-sm text-muted-foreground">—</p> : (
                      <>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {kinds.flatMap(({ kind, documents }) => documents.map((document) => {
                            const key = documentKey(kind, index, document);
                            return <DocumentTile key={key} label={kinds.length > 1 ? `${document} (${kind})` : document} file={files[key]} onFile={(file) => onFile(key, file)} />;
                          }))}
                        </div>
                        <p className={cn("mt-1 text-xs font-semibold", missing ? "text-amber-700" : "text-emerald-700")}>{missing ? `${missing} to upload` : "Documents added"}</p>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" />PDF, JPG or PNG, up to 5 MB. Documents are stored privately and shared only with the agency processing the visa / permit.</p>
    </div>
  );
}

/** "Do you want flights?" — asked for every package. */
export function FlightQuestion({ value, onChange, enquiry }: { value: boolean | null; onChange: (value: boolean) => void; enquiry: boolean }) {
  return (
    <section className="rounded-xl border bg-secondary/20 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="flex items-center gap-2 font-semibold"><Plane className="size-4 text-primary" />Do you want flights for this trip?</p>
        <div className="flex shrink-0 gap-2">
          {([[true, "Yes, add flights"], [false, "No, I'll arrange"]] as const).map(([option, label]) => (
            <button key={label} type="button" onClick={() => onChange(option)} className={cn("rounded-full border px-4 py-2 text-sm font-semibold", value === option ? "border-primary bg-primary text-white" : "bg-white hover:bg-secondary")}>{label}</button>
          ))}
        </div>
      </div>
      {value ? <p className="mt-3 text-sm text-muted-foreground">{enquiry ? "Our team will include flights when they contact you." : "After you review the package you will pick your flights; the package and flights are paid together in one payment."}</p> : null}
    </section>
  );
}
