/*
 * Small flat illustrations in the Voibee palette (navy primary #0d4884,
 * magenta accent #a40860, cream secondary #f4e8c0), used by the home quick
 * links and the navbar links.
 */
const NAVY = "#0d4884";
const MAGENTA = "#a40860";
const CREAM = "#f4e8c0";

function Shadow() {
  return <ellipse cx="32" cy="55" rx="20" ry="3.5" fill={CREAM} />;
}

export function HolidayIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <path d="M33 22 L27 53" stroke={NAVY} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M10 24 C14 10, 46 4, 56 22 Z" fill={MAGENTA} />
      <path d="M10 24 C17 19, 24 19, 29 22 C35 18, 44 18, 56 22" fill="none" stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
      <path d="M29 22 C30 12, 36 8, 41 9" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
      <circle cx="44" cy="47" r="7" fill="#ffffff" stroke={NAVY} strokeWidth="2" />
      <path d="M38 45 C42 47, 46 47, 50 45 M44 40 C42 44, 42 50, 44 54" fill="none" stroke={MAGENTA} strokeWidth="1.8" />
    </svg>
  );
}

export function FlightIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <g transform="rotate(-30 32 30)">
        <path d="M8 31 C8 28, 12 27, 18 27 L50 27 C55 27, 58 29, 58 31 C58 33, 55 35, 50 35 L18 35 C12 35, 8 34, 8 31 Z" fill="#ffffff" stroke={NAVY} strokeWidth="2.2" />
        <path d="M27 27 L37 10 L43 10 L38 27 Z" fill={MAGENTA} stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
        <path d="M27 35 L37 52 L43 52 L38 35 Z" fill={MAGENTA} stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
        <path d="M11 27 L9 19 L14 19 L19 27 Z" fill={NAVY} />
        <circle cx="46" cy="31" r="1.6" fill={NAVY} /><circle cx="41" cy="31" r="1.6" fill={NAVY} /><circle cx="36" cy="31" r="1.6" fill={NAVY} />
      </g>
    </svg>
  );
}

export function HotelIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <rect x="13" y="12" width="22" height="42" rx="2" fill="#ffffff" stroke={NAVY} strokeWidth="2.2" />
      <rect x="35" y="26" width="16" height="28" rx="2" fill={MAGENTA} stroke={NAVY} strokeWidth="2.2" />
      {[17, 26].flatMap((x) => [17, 25, 33, 41].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="5" height="5" rx="0.8" fill={NAVY} />))}
      <rect x="39" y="31" width="8" height="4" rx="0.8" fill="#ffffff" opacity="0.9" />
      <rect x="39" y="39" width="8" height="4" rx="0.8" fill="#ffffff" opacity="0.9" />
      <rect x="21" y="47" width="6" height="7" rx="1" fill={CREAM} stroke={NAVY} strokeWidth="1.6" />
    </svg>
  );
}

export function ActivityIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <path d="M6 52 L24 22 L34 36 L42 26 L58 52 Z" fill="#ffffff" stroke={NAVY} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 22 L29 30 L26 32 L22 28 L19 31 Z" fill={NAVY} />
      <path d="M42 26 L46 33 L43 34 L40 31 Z" fill={NAVY} />
      <path d="M30 52 C33 44, 40 40, 47 41" fill="none" stroke={MAGENTA} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
      <path d="M45 10 L45 22" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <path d="M45 10 L55 13 L45 16 Z" fill={MAGENTA} />
    </svg>
  );
}


export function HomeIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <path d="M10 30 L32 11 L54 30" fill="none" stroke={NAVY} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 27 L16 53 L48 53 L48 27 L32 14 Z" fill="#ffffff" stroke={NAVY} strokeWidth="2.2" strokeLinejoin="round" />
      <rect x="27" y="37" width="10" height="16" rx="1.5" fill={MAGENTA} stroke={NAVY} strokeWidth="1.8" />
      <rect x="19" y="33" width="6" height="6" rx="0.8" fill={NAVY} />
      <rect x="39" y="33" width="6" height="6" rx="0.8" fill={NAVY} />
      <path d="M42 16 L42 22 L46 25 L46 16 Z" fill={MAGENTA} />
    </svg>
  );
}

export function CirclesIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <circle cx="18" cy="24" r="6" fill="#ffffff" stroke={NAVY} strokeWidth="2" />
      <path d="M8 46 C8 37, 12 33, 18 33 C24 33, 28 37, 28 46 Z" fill="#ffffff" stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="46" cy="24" r="6" fill="#ffffff" stroke={NAVY} strokeWidth="2" />
      <path d="M36 46 C36 37, 40 33, 46 33 C52 33, 56 37, 56 46 Z" fill="#ffffff" stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="32" cy="22" r="7" fill={MAGENTA} stroke={NAVY} strokeWidth="2" />
      <path d="M20 52 C20 41, 25 36, 32 36 C39 36, 44 41, 44 52 Z" fill={MAGENTA} stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function BookingsIcon({ className = "size-12 sm:size-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <Shadow />
      <path d="M25 18 L25 13 C25 11, 27 10, 29 10 L35 10 C37 10, 39 11, 39 13 L39 18" fill="none" stroke={NAVY} strokeWidth="2.4" />
      <rect x="13" y="18" width="38" height="34" rx="5" fill="#ffffff" stroke={NAVY} strokeWidth="2.2" />
      <path d="M13 29 L51 29" stroke={NAVY} strokeWidth="2" />
      <rect x="22" y="25" width="5" height="8" rx="1" fill={MAGENTA} />
      <rect x="37" y="25" width="5" height="8" rx="1" fill={MAGENTA} />
      <path d="M24 41 L29 46 L40 36" fill="none" stroke={MAGENTA} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
