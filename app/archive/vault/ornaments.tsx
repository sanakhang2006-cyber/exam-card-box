/* Simple original SVG ornaments for the Memory Vault (no external assets). */

const EMBLEMS = [
  // eye
  <g key="eye"><path d="M4 20q16-14 32 0q-16 14-32 0z" /><circle cx="20" cy="20" r="5" /></g>,
  // star
  <g key="star"><path d="M20 4l4 11h11l-9 7 3 11-9-7-9 7 3-11-9-7h11z" /></g>,
  // key
  <g key="key"><circle cx="13" cy="20" r="7" /><path d="M20 20h16M30 20v6M35 20v4" /></g>,
  // moon
  <g key="moon"><path d="M26 6a14 14 0 1 0 8 22A11 11 0 0 1 26 6z" /></g>,
  // tower
  <g key="tower"><path d="M12 36V14l8-8 8 8v22z" /><path d="M17 36v-8h6v8M16 18h8" /></g>,
  // flame
  <g key="flame"><path d="M20 4q10 12 4 20q6-2 6 6a10 10 0 0 1-20 0q0-8 10-26z" /></g>,
];

export function Emblem({ index, className }: { index: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      {EMBLEMS[((index % EMBLEMS.length) + EMBLEMS.length) % EMBLEMS.length]}
    </svg>
  );
}

/** Gold corner flourish for the ornate frame (rotated per corner in CSS). */
export function Flourish({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" stroke="#c9a24a" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 76V20Q4 4 20 4h56" />
      <path d="M12 76V26q0-14 14-14h50" opacity="0.6" />
      <path d="M20 20q10-2 12 8q-8 6-12-2" />
      <circle cx="20" cy="20" r="3" fill="#c9a24a" />
      <path d="M40 4q4 8 0 12M4 40q8 4 12 0" />
    </svg>
  );
}

export function WaxSeal({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <path d="M30 3l6 4 7-1 3 6 6 3-1 7 4 6-4 6 1 7-6 3-3 6-7-1-6 4-6-4-7 1-3-6-6-3 1-7-4-6 4-6-1-7 6-3 3-6 7 1z" fill="#7a0d12" />
      <circle cx="30" cy="30" r="17" fill="#8e141a" stroke="#5a080c" strokeWidth="2" />
      <path d="M30 17l4 9h9l-7 6 3 9-9-6-9 6 3-9-7-6h9z" fill="none" stroke="#c75a52" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function InkDivider({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 20" className={className} preserveAspectRatio="none" aria-hidden="true">
      <path d="M4 10q70-8 140 0M156 10q70 8 140 0" fill="none" stroke="#3a2a18" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M150 3l5 7-5 7-5-7z" fill="#3a2a18" />
    </svg>
  );
}

export function Quill({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 200" className={className} aria-hidden="true">
      <path d="M30 196L32 120" stroke="#2a1a10" strokeWidth="2" />
      <path d="M32 150Q4 110 14 50Q22 16 44 4Q52 40 46 80Q40 120 32 150z" fill="#4a0e1a" stroke="#2a0608" strokeWidth="1.5" />
      <path d="M32 148Q30 90 42 14" fill="none" stroke="#c9a24a" strokeWidth="1.2" opacity="0.7" />
      <path d="M30 196l-3-10 6 0z" fill="#1a120a" />
    </svg>
  );
}

export function Compass({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" stroke="#3a2a18" strokeWidth="1.4" aria-hidden="true">
      <circle cx="50" cy="50" r="30" />
      <circle cx="50" cy="50" r="22" opacity="0.6" />
      <path d="M50 8l6 36 36 6-36 6-6 36-6-36-36-6 36-6z" fill="rgba(58,42,24,0.25)" />
      <text x="50" y="6" textAnchor="middle" fontSize="8" fill="#3a2a18" stroke="none">N</text>
    </svg>
  );
}
