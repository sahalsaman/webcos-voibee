"use client";

export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Flight & travellers", "Seats, meals & baggage", "Payment"];
  return <ol className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">{steps.map((step, index) => <li key={step} className="flex items-center gap-2"><span className={`grid size-6 place-items-center rounded-full ${index + 1 <= current ? "bg-primary text-white" : "bg-slate-200 text-slate-500"}`}>{index + 1}</span><span className={index + 1 === current ? "text-slate-900" : "text-slate-500"}>{step}</span>{index < steps.length - 1 ? <span className="mx-1 h-px w-6 bg-slate-300" /> : null}</li>)}</ol>;
}
