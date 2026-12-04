"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import styles from "./entrance.module.css";

// Fixed values (not random) so server and client render the same markup.
const DUST = Array.from({ length: 24 }, (_, i) => ({
  x: `${(i * 37 + 11) % 100}%`,
  s: `${2 + (i % 3)}px`,
  d: `${14 + ((i * 7) % 16)}s`,
  delay: `${-((i * 5) % 20)}s`,
  dx: `${((i % 5) - 2) * 30}px`,
}));

export default function Entrance() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    router.prefetch("/dashboard");
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [router]);

  function enter() {
    if (leaving) return;
    setLeaving(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(() => router.push("/dashboard"), reduced ? 0 : 800);
  }

  return (
    <main className={styles.stage}>
      <div className={styles.bg} aria-hidden="true" />
      <div className={styles.arch} aria-hidden="true" />
      <div className={styles.rays} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogHigh}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogLow}`} aria-hidden="true" />
      <div className={`${styles.candle} ${styles.candleLeft}`} aria-hidden="true" />
      <div className={`${styles.candle} ${styles.candleRight}`} aria-hidden="true" />
      <div aria-hidden="true">
        {DUST.map((p, i) => (
          <span
            key={i}
            className={styles.dust}
            style={
              {
                "--x": p.x,
                "--s": p.s,
                "--d": p.d,
                "--delay": p.delay,
                "--dx": p.dx,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.content}>
        <p className={styles.status} role="status">
          <span className={styles.dot} aria-hidden="true" />
          RESURRECTION PROTOCOL ACTIVATED
        </p>
        <h1 className={styles.title} data-text="THE HAUNTED ARCHIVE">
          THE HAUNTED ARCHIVE
        </h1>
        <p className={styles.subtitle}>Your forgotten lectures have returned.</p>
        <p className={styles.small}>Every forgotten lesson deserves a second life.</p>
        <button type="button" className={styles.enter} onClick={enter} disabled={leaving}>
          ENTER THE ARCHIVE
        </button>
      </div>

      <div className={`${styles.fade} ${leaving ? styles.fadeOn : ""}`} aria-hidden="true" />
    </main>
  );
}
