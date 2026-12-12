"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, CalendarClock, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { sessionFetch } from "@/lib/portal-api-client";
import { formatINR } from "@/lib/utils";
import type { FlightAfterSales as Options } from "@/types/portal/dashboard";

/** Cancel / change-date actions for a traveller's ticketed flight (detail page). */
export function FlightAfterSales({ transactionId, options }: { transactionId: number; options: Options | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const cancellation = options?.cancellation;

  async function cancel() {
    setBusy(true);
    try {
      const response = await sessionFetch("/api/storefront", { method: "POST", body: JSON.stringify({ operation: "cancelFlightBooking", args: [transactionId, remarks] }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.message || "Cancellation failed");
      const results = (payload.data?.results || []) as Array<{ status: string; message?: string }>;
      const failed = results.find((item) => item.status === "failed");
      if (failed) throw new Error(`${failed.message || "The airline could not cancel this booking."} Please contact us to cancel.`);
      toast.success(results.some((item) => item.status === "cancelled") ? "Your booking is cancelled. The agency will refund you as per the airline's refund." : "Cancellation requested. We'll update you once the airline confirms it.");
      setOpen(false);
      router.refresh();
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Cancellation failed");
    } finally {
      setBusy(false);
    }
  }

  if (cancellation?.status && cancellation.status !== "failed") {
    return (
      <Card className="border-red-200 bg-red-50/60"><CardContent className="space-y-1 p-4 text-sm text-red-900">
        <p className="font-bold">{cancellation.status === "requested" ? "Cancellation requested" : "Booking cancelled"}</p>
        {cancellation.message ? <p>Airline: {cancellation.message}</p> : null}
        <p>{cancellation.refundAmount === null || cancellation.refundAmount === undefined ? "Your refund will be confirmed once the airline completes the cancellation." : `Refund from airline: ${formatINR(cancellation.refundAmount)}. Our team will credit it to your original payment method.`}</p>
      </CardContent></Card>
    );
  }
  // e.g. a changed (reissued) ticket the airline does not let us cancel online.
  const contactNote = options && !options.canCancel && /contact/i.test(options.reason || "") ? options.reason : "";
  if (!options || (!options.canCancel && !options.canReissue && !contactNote)) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Manage booking</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.canReissue ? (
          <Button asChild variant="outline" className="h-12 justify-start gap-2"><Link href={`/flights/reissue?transactionId=${transactionId}`}><CalendarClock className="size-5 text-primary" />Change travel date</Link></Button>
        ) : null}
        {options.canCancel ? (
          <Button type="button" variant="outline" className="h-12 justify-start gap-2 text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => setOpen(true)}><Ban className="size-5" />Cancel booking</Button>
        ) : null}
      </div>
      {contactNote ? <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{contactNote}</p> : null}

      {open ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => !busy && setOpen(false)}>
          <div className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Cancel booking">
            <div className="flex items-start justify-between gap-3">
              <div><h3 className="text-lg font-bold">Cancel this booking?</h3><p className="text-sm text-muted-foreground">Ref {transactionId}</p></div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} disabled={busy} aria-label="Close"><X className="size-5" /></Button>
            </div>
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Airline cancellation charges apply as per the fare rules. {options.autoCancel ? "The airline cancels instantly." : "The airline confirms the cancellation shortly after your request."} Your refund (fare minus charges) is credited by our team once the airline confirms it.</p>
            <label className="block text-sm font-semibold">Reason (optional)<textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} maxLength={200} rows={2} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-normal" /></label>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Keep booking</Button>
              <Button type="button" className="bg-red-600 text-white hover:bg-red-700" onClick={() => void cancel()} disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Cancel booking</Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
