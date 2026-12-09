"use client";

import { Children, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Horizontal snap-scrolling row with position dots. On phones items show as a
 * swipeable row with the next card peeking; `className` can switch larger
 * screens to a grid (e.g. "sm:grid sm:grid-cols-2").
 */
export function SwipeRow({ children, label, className, itemClassName, dotsClassName = "sm:hidden" }: { children: ReactNode; label: string; className?: string; itemClassName?: string; dotsClassName?: string }) {
  const items = Children.toArray(children);
  const row = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  function onScroll() {
    const element = row.current;
    const first = element?.firstElementChild as HTMLElement | null;
    if (!element || !first) return;
    const step = first.offsetWidth + parseFloat(getComputedStyle(element).columnGap || "0");
    setActive(Math.min(items.length - 1, Math.round(element.scrollLeft / Math.max(step, 1))));
  }

  function go(index: number) {
    const element = row.current;
    const target = element?.children[index] as HTMLElement | undefined;
    if (element && target) element.scrollTo({ left: target.offsetLeft - element.offsetLeft - parseFloat(getComputedStyle(element).paddingLeft || "0"), behavior: "smooth" });
  }

  return (
    <div className="min-w-0">
      <div ref={row} onScroll={onScroll} role="list" aria-label={label}
        className={cn("-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
        {items.map((item, index) => <div key={index} role="listitem" className={cn("w-[84%] shrink-0 snap-start", itemClassName)}>{item}</div>)}
      </div>
      {items.length > 1 ? (
        <div className={cn("mt-1 flex justify-center", dotsClassName)}>
          {items.map((_, index) => (
            <button key={index} type="button" onClick={() => go(index)} aria-label={`Show item ${index + 1} of ${items.length}`} aria-current={index === active ? "true" : undefined} className="flex h-6 min-w-6 items-center justify-center px-1">
              <span className={cn("block h-1.5 rounded-full transition-all", index === active ? "w-6 bg-primary" : "w-1.5 bg-slate-300")} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Review text clamped to three lines with a working "Read more" toggle. */
export function ExpandableText({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className={cn(className, open ? "" : "line-clamp-3")}>{text}</p>
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="mt-auto min-h-8 pt-3 text-left text-sm font-medium text-primary">{open ? "Show less" : "Read more"}</button>
    </>
  );
}
