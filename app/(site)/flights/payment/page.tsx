"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { CheckoutSteps } from "@/components/flight/checkout-steps";
import { checkoutJourneys, clock, dayLabel } from "@/lib/flight-checkout";
import { useStoredCheckout } from "@/components/flight/use-stored-checkout";

declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void }; } }
function loadRazorpay(): Promise<boolean> { return new Promise((resolve) => { if (window.Razorpay) return resolve(true); const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.onload = () => resolve(true); script.onerror = () => resolve(false); document.body.appendChild(script); }); }

export default function FlightPaymentPage() {
  const router = useRouter();
  const query = useSearchParams();
  const transactionId = Number(query.get("transactionId") || 0);
  const tui = query.get("tui") || "";
  const checkoutId = query.get("checkout");
  // The payable amount is the supplier NetAmount stored by the portal at
  // CreateItinerary (all legs, including add-ons), never a URL value.
  const [amount, setAmount] = useState(0);
  const { checkout } = useStoredCheckout(checkoutId);
  const [paying, setPaying] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(Boolean(transactionId && tui));
  const [awaitingBooking, setAwaitingBooking] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!transactionId || !tui) return;
    portalFlightFetch("/api/storefront/flights/booking-status", { method: "POST", body: JSON.stringify({ transactionId, tui }) })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        setAmount(Number(payload?.data?.amount || 0));
        const paymentStatus = String(payload?.data?.paymentStatus || "");
        const status = String(payload?.data?.status || "");
        if (paymentStatus && !["pending", "failed", "razorpay_created"].includes(paymentStatus) || ["supplier_payment_pending_status", "supplier_booking_in_progress", "supplier_failed", "supplier_confirmed"].includes(status)) {
          router.replace(`/flights/booking-status?transactionId=${encodeURIComponent(String(transactionId))}&tui=${encodeURIComponent(tui)}`);
        }
      }).finally(() => setCheckingStatus(false));
  }, [router, transactionId, tui]);

  async function payWithRazorpay() {
    if (!transactionId || !tui || !amount) {
      setError("This payment link is incomplete. Return to the booking page and validate the fare again.");
      return;
    }
    setPaying(true);
    setError("");
    try {
      const response = await portalFlightFetch("/api/storefront/flights/razorpay/order", { method: "POST", body: JSON.stringify({ transactionId, tui }) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Payment could not be started");
      const order = payload.data;
      if (!await loadRazorpay() || !window.Razorpay) throw new Error("Razorpay checkout could not be loaded");
      const RazorpayCheckout = window.Razorpay;
      const razorpayCheckout = new RazorpayCheckout({ key: order.keyId, amount: Number(order.amount) * 100, currency: order.currency || "INR", name: "Voibee", description: `Flight itinerary ${transactionId}`, order_id: order.razorpayOrderId, prefill: checkout?.contact ? { contact: `${checkout.contact.countryCode}${checkout.contact.mobile}`, email: checkout.contact.email, name: checkout.travellers?.[0] ? `${checkout.travellers[0].firstName} ${checkout.travellers[0].lastName}` : undefined } : undefined, theme: { color: "#0d4f8b" }, modal: { ondismiss: () => setPaying(false) }, handler: async (gatewayPayment: Record<string, string>) => {
        setAwaitingBooking(true);
        try {
          const verification = await portalFlightFetch("/api/storefront/flights/razorpay/verify", { method: "POST", body: JSON.stringify({ transactionId, tui, ...gatewayPayment }) });
          const verified = await verification.json();
          if (!verification.ok || !verified.success) throw new Error(verified.message || "Flight payment verification failed");
          router.push(`/flights/booking-status?transactionId=${encodeURIComponent(String(transactionId))}&tui=${encodeURIComponent(tui)}`);
        } catch (reason) {
          // Payment may already be captured even when the supplier returns a
          // pending/error response. Always show the authoritative booking state.
          router.push(`/flights/booking-status?transactionId=${encodeURIComponent(String(transactionId))}&tui=${encodeURIComponent(tui)}`);
        } finally { setPaying(false); }
      }});
      razorpayCheckout.open();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Payment could not be completed");
    } finally {
      setPaying(false);
    }
  }

  const journeys = checkout ? checkoutJourneys(checkout) : [];
  const formattedAmount = amount ? `INR ${amount.toLocaleString("en-IN")}` : "—";
  return <main className="min-h-screen bg-[#f4f7fb] px-5 py-10 text-slate-900"><div className="mx-auto max-w-xl"><Link href={checkoutId ? `/flights/addons?checkout=${encodeURIComponent(checkoutId)}` : "/flights"} className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />Back</Link><CheckoutSteps current={3} /><section className="mt-5 rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><CreditCard className="size-6" /></div><p className="mt-5 text-sm font-bold uppercase tracking-[.14em] text-primary">Flight payment</p><h1 className="mt-2 text-3xl font-extrabold">{awaitingBooking ? "Confirming your booking" : "Complete your booking"}</h1><p className="mt-2 text-sm leading-6 text-slate-500">{awaitingBooking ? "Your Razorpay payment was successful. Please wait while we receive the airline booking response." : "Pay securely with this tenant's Razorpay account. Once confirmed, we submit the booking to the airline."}</p><div className="mt-7 space-y-3 rounded-2xl bg-slate-50 p-5"><div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Itinerary reference</span><b>{transactionId || "—"}</b></div>{journeys.map((journey) => <div key={journey.key} className="flex justify-between gap-4 text-sm"><span className="text-slate-500">{journey.label}</span><b className="text-right">{journey.from} → {journey.to} · {dayLabel(journey.departure)} {clock(journey.departure)}</b></div>)}<div className="flex justify-between gap-4 border-t pt-3 text-lg"><span className="font-bold">Total amount</span><b className="text-primary">{formattedAmount}</b></div></div>{awaitingBooking ? <div className="mt-6 flex items-center gap-3 rounded-xl bg-primary/5 p-5 text-sm text-primary"><Loader2 className="size-5 animate-spin" /><span><b className="block">Waiting for airline booking response</b><span className="text-slate-600">Do not refresh or make another payment.</span></span></div> : <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><ShieldCheck className="mr-2 inline size-4" />After Razorpay verifies your payment, Voibee submits the held itinerary to the airline.</div>}{error ? <p className="mt-5 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">{error}</p> : null}{success ? <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="mr-2 inline size-4" />{success}</p> : awaitingBooking ? null : <Button className="mt-6 h-12 w-full rounded-xl" disabled={checkingStatus || paying || !amount} onClick={() => void payWithRazorpay()}>{checkingStatus || paying ? <><Loader2 className="size-4 animate-spin" />Checking booking…</> : <>Pay {formattedAmount} securely</>}</Button>}</section></div></main>;
}
