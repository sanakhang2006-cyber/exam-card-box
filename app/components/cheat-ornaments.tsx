/* Original decorative SVGs for the Survival Cheat Sheet cards. All are aria-hidden and carry no study content. */

type P = { className?: string };

/** Cobweb for a top corner of the screen (mirrored in CSS for the right side). */
export function Cobweb({ className }: P) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <g fill="none" stroke="rgba(232, 220, 192, 0.28)" strokeWidth="0.8">
        <path d="M0 0L100 6M0 0L82 42M0 0L44 82M0 0L6 100" />
        <path d="M22 1Q19 11 18 18Q11 19 1 22" />
        <path d="M45 3Q38 22 35 35Q22 38 3 45" />
        <path d="M70 5Q57 34 52 52Q34 57 5 70" />
      </g>
    </svg>
  );
}

/** Skull and crossed bones; the eye sockets glow and blink (eyeClass). */
export function SkullEmblem({ className, eyeClass }: P & { eyeClass?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g stroke="#c9a24a" strokeWidth="3" strokeLinecap="round">
        <path d="M8 38L40 44M40 38L8 44" />
      </g>
      <path d="M24 5c-9 0-15 6-15 14 0 5 2 8 5 10v5h20v-5c3-2 5-5 5-10 0-8-6-14-15-14z" fill="#d9ceb4" />
      <path d="M19 34v3M24 34v3M29 34v3" stroke="#2a2218" strokeWidth="1.6" />
      <path d="M22.5 26l1.5 3 1.5-3z" fill="#2a2218" />
      <circle cx="18" cy="20" r="4" fill="#1a0c0c" />
      <circle cx="30" cy="20" r="4" fill="#1a0c0c" />
      <g className={eyeClass}>
        <circle cx="18" cy="20" r="1.8" fill="#ff2a2a" />
        <circle cx="30" cy="20" r="1.8" fill="#ff2a2a" />
      </g>
    </svg>
  );
}

/** A watching eye; the iris blinks (eyeClass). */
export function EyeEmblem({ className, eyeClass }: P & { eyeClass?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M3 24q21-20 42 0q-21 20-42 0z" fill="#1a0c0c" stroke="#c9a24a" strokeWidth="2" />
      <path d="M24 6v6M24 36v6M8 10l4 5M40 10l-4 5" stroke="#c9a24a" strokeWidth="1.6" strokeLinecap="round" />
      <g className={eyeClass}>
        <circle cx="24" cy="24" r="7" fill="#8e141a" />
        <circle cx="24" cy="24" r="3" fill="#ff3a2a" />
      </g>
    </svg>
  );
}

/** Red wax seal for the bottom of the checklist scroll. */
export function WaxSeal({ className }: P) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <path d="M30 3l6 4 7-1 3 6 6 3-1 7 4 6-4 6 1 7-6 3-3 6-7-1-6 4-6-4-7 1-3-6-6-3 1-7-4-6 4-6-1-7 6-3 3-6 7 1z" fill="#7a0d12" />
      <circle cx="30" cy="30" r="17" fill="#8e141a" stroke="#5a080c" strokeWidth="2" />
      <path d="M30 17l4 9h9l-7 6 3 9-9-6-9 6 3-9-7-6h9z" fill="none" stroke="#d0655c" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
