"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ArchiveView } from "../archive/ArchiveSidebar";
import type { QuizSessionRecord } from "../../lib/types";
import styles from "./history.module.css";

export interface HistoryViewProps {
  /** Saved quiz sessions (real data from progress-store). */
  sessions: QuizSessionRecord[];
  /** True when saved data existed but could not be read. */
  corrupt?: boolean;
  /** Whether a study set is open, so Notes, Cards, Cheat Sheet and Quiz can be opened. */
  hasActive?: boolean;
  onNavigate?: (view: ArchiveView) => void;
}

type Band = "high" | "mid" | "low";

function percent(r: QuizSessionRecord): number {
  return r.answered > 0 ? Math.round((r.correct / r.answered) * 100) : 0;
}
function band(p: number): Band {
  return p >= 80 ? "high" : p >= 50 ? "mid" : "low";
}
function when(iso: string): { date: string; time: string } | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return {
    date: d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }),
    time: d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
  };
}

const DUST = Array.from({ length: 16 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${18 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));

/* ---------- Small original SVG icons ---------- */
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
function Icon({ name, className }: { name: string; className?: string }) {
  const p = { viewBox: "0 0 24 24", className, "aria-hidden": true as const };
  switch (name) {
    case "notes":
      return (<svg {...p}><g {...stroke}><path d="M4 5q4-2 8 0v14q-4-2-8 0z" /><path d="M20 5q-4-2-8 0v14q4-2 8 0z" /></g></svg>);
    case "cards":
      return (<svg {...p}><g {...stroke}><rect x="3" y="6" width="11" height="15" rx="1.5" transform="rotate(-8 8 13)" /><rect x="10" y="3" width="11" height="15" rx="1.5" transform="rotate(8 15 10)" /></g></svg>);
    case "cheat":
      return (<svg {...p}><g {...stroke}><path d="M6 3h10l3 3v15H6z" /><path d="M9 9h7M9 13h7M9 17h4" /></g></svg>);
    case "history":
      return (<svg {...p}><g {...stroke}><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v4h4" /><path d="M12 8v4l3 2" /></g></svg>);
    case "quiz":
      return (<svg {...p}><g {...stroke}><path d="M6 3h12l-3 9 3 9H6l3-9z" /><path d="M10 12h4" /></g></svg>);
    case "book":
      return (<svg {...p}><g {...stroke}><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" /><path d="M5 18a2 2 0 0 1 2-2h11" /><path d="M9 8h5" /></g></svg>);
    case "calendar":
      return (<svg {...p}><g {...stroke}><rect x="4" y="5" width="16" height="15" rx="1.5" /><path d="M4 10h16M8 3v4M16 3v4" /></g></svg>);
    case "trophy":
      return (<svg {...p}><g {...stroke}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5q0 4 3 5M16 6h3q0 4-3 5M12 13v4M8 20h8M9 17h6" /></g></svg>);
    case "check":
      return (<svg {...p}><path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);
    case "hourglass":
      return (<svg {...p}><g {...stroke}><path d="M7 3h10M7 21h10M8 3q0 6 4 9-4 3-4 9M16 3q0 6-4 9 4 3 4 9" /></g></svg>);
    case "skull":
      return (<svg {...p}><path d="M12 3C7.5 3 4.5 6 4.5 10c0 2.6 1.2 4.4 3 5.4V19h9v-3.6c1.8-1 3-2.8 3-5.4C19.5 6 16.5 3 12 3z" fill="currentColor" /><circle cx="9" cy="10.5" r="1.9" fill="#1a0c0c" /><circle cx="15" cy="10.5" r="1.9" fill="#1a0c0c" /><path d="M11.2 14h1.6l-.8-1.6z" fill="#1a0c0c" /></svg>);
    case "chart":
      return (<svg {...p}><g {...stroke}><path d="M4 20h16" /><path d="M7 20v-6M11 20V9M15 20v-8M19 20V5" strokeWidth="2.6" /></g></svg>);
    case "arrowLeft":
      return (<svg {...p}><g {...stroke}><path d="M19 12H5M11 6l-6 6 6 6" /></g></svg>);
    case "chevron":
      return (<svg {...p}><g {...stroke}><path d="M9 6l6 6-6 6" /></g></svg>);
    default:
      return null;
  }
}

/** Raven silhouette perched beside the window (decorative). */
function Raven({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 110" className={className} aria-hidden="true">
      <path d="M14 104l12-6M30 104l8-8" stroke="#0a0505" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M22 96q2-30 26-44q-6-18 8-28q12-8 24-2l16-4-9 9q8 14-1 30q20 10 34 34q-20-8-38-7l-8 10h-6l3-10q-12 2-24 0l-6 12h-6l4-12q-10-1-17 12z"
        fill="#090505"
      />
      <circle cx="74" cy="30" r="2.4" fill="#c41e1e" />
    </svg>
  );
}

/** A candle with a flickering flame (decorative). */
function Candle({ className, flameClass, height = 70 }: { className?: string; flameClass?: string; height?: number }) {
  return (
    <svg viewBox={`0 0 40 ${height + 40}`} className={className} aria-hidden="true">
      <ellipse cx="20" cy="18" rx="18" ry="20" fill="rgba(255, 170, 70, 0.22)" className={flameClass} />
      <g className={flameClass}>
        <path d="M20 4q7 10 0 22q-7-12 0-22z" fill="#ffb347" />
        <path d="M20 14q3 5 0 10q-3-5 0-10z" fill="#fff1c4" />
      </g>
      <rect x="13" y="28" width="14" height={height} rx="2" fill="#e8dcc0" />
      <path d={`M15 32q3 8 1 ${Math.min(30, height - 10)}`} stroke="#9e1b1b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function HistoryView({ sessions, corrupt = false, hasActive = false, onNavigate = () => {} }: HistoryViewProps) {
  // Newest first (getSessionHistory already sorts; sorting a copy keeps that true whatever is passed in).
  const records = [...sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const [openId, setOpenId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastOpened = useRef<string | null>(null);

  // Statistics from the real saved history only.
  const percents = records.map(percent);
  const total = records.length;
  const average = total ? Math.round(percents.reduce((a, b) => a + b, 0) / total) : null;
  const best = total ? Math.max(...percents) : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && openId !== null && !dialog.open) dialog.showModal();
  }, [openId]);

  function openDetails(id: string) {
    lastOpened.current = id;
    setOpenId(id);
  }
  function onClosed() {
    setOpenId(null);
    const id = lastOpened.current;
    if (id) buttonRefs.current[id]?.focus();
  }

  const nav: { label: string; icon: string; view: ArchiveView; needsSet: boolean }[] = [
    { label: "Notes", icon: "notes", view: "notes", needsSet: true },
    { label: "Cards", icon: "cards", view: "cards", needsSet: true },
    { label: "Cheat Sheet", icon: "cheat", view: "cheat", needsSet: true },
    { label: "History", icon: "history", view: "history", needsSet: false },
    { label: "Quiz", icon: "quiz", view: "quiz", needsSet: true },
  ];

  const opened = openId ? records.find((r) => r.id === openId) ?? null : null;
  const openedWhen = opened ? when(opened.completedAt) : null;
  const openedPct = opened ? percent(opened) : 0;

  return (
    <div className={styles.page}>
      <div className={styles.bg} aria-hidden="true">
        <Image src="/art/bg-crypt.png" alt="" fill preload sizes="100vw" className={styles.bgImg} />
      </div>
      <div className={styles.moon} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
      <div className={styles.dustLayer} aria-hidden="true">
        {DUST.map((p, i) => (
          <span key={i} className={styles.dust} style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties} />
        ))}
      </div>
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.decoLeft} aria-hidden="true">
        <Raven className={styles.raven} />
        <Candle className={styles.candleTall} flameClass={styles.flame} height={90} />
        <Candle className={styles.candleShort} flameClass={styles.flame} height={55} />
        <Icon name="skull" className={styles.skull} />
      </div>
      <div className={styles.decoRight} aria-hidden="true">
        <Candle className={styles.candleShort} flameClass={styles.flame} height={60} />
        <Candle className={styles.candleTall} flameClass={styles.flame} height={95} />
      </div>

      <header className={styles.topbar}>
        <Link href="/" className={styles.logo}>
          <span>THE</span> HAUNTED <span>ARCHIVE</span>
        </Link>
        <nav aria-label="Archive" className={styles.nav}>
          <ul>
            {nav.map((item) => (
              <li key={item.label}>
                {item.view === "history" ? (
                  <span className={`${styles.navBtn} ${styles.navActive}`} aria-current="page">
                    <Icon name={item.icon} className={styles.navIcon} />
                    {item.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.navBtn}
                    disabled={item.needsSet && !hasActive}
                    onClick={() => onNavigate(item.view)}
                  >
                    <Icon name={item.icon} className={styles.navIcon} />
                    {item.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className={styles.main}>
        <section className={styles.banner} aria-labelledby="history-heading">
          <h1 id="history-heading" className={styles.bannerTitle}>Quiz History</h1>
          <p className={styles.bannerSub}>Your past battles, recorded in the archives...</p>
          <Icon name="skull" className={styles.bannerSkull} />
        </section>

        {corrupt && (
          <p className={styles.notice} role="status">
            Saved data could not be read; starting fresh.
          </p>
        )}

        {total === 0 ? (
          <div className={styles.empty}>
            <h2>The archive holds no battles yet</h2>
            <p>Finish a quiz and your attempt will be recorded here.</p>
            {hasActive && (
              <button type="button" className={styles.detailsBtn} onClick={() => onNavigate("quiz")}>
                Enter the Arena
              </button>
            )}
          </div>
        ) : (
          <ol className={styles.records} aria-label="Quiz attempts, newest first">
            {records.map((r, i) => {
              const pct = percents[i];
              const b = band(pct);
              const w = when(r.completedAt);
              return (
                <li key={r.id} className={styles.record} style={{ "--i": i } as CSSProperties}>
                  <div className={styles.recordInner}>
                    <span className={`${styles.seal} ${styles[b]}`} aria-hidden="true">
                      <Icon name={b === "low" ? "skull" : b === "mid" ? "hourglass" : "check"} className={styles.sealIcon} />
                    </span>
                    <div className={styles.lecture}>
                      <Icon name="book" className={styles.inkIcon} />
                      <h2 className={styles.lectureTitle}>{r.studySetTitle || "Untitled"}</h2>
                    </div>
                    <div className={styles.meta}>
                      <Icon name="calendar" className={styles.inkIcon} />
                      {w ? (
                        <time dateTime={r.completedAt}>
                          <span className={styles.metaMain}>{w.date}</span>
                          <span className={styles.metaSub}>{w.time}</span>
                        </time>
                      ) : (
                        <span className={styles.metaMain}>Date unknown</span>
                      )}
                    </div>
                    <div className={styles.meta}>
                      <Icon name="trophy" className={styles.inkIcon} />
                      <span>
                        <span className={styles.metaMain}>
                          {r.correct} / {r.answered}
                        </span>
                        <span className={styles.metaSub}>{pct}%</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      ref={(el) => {
                        buttonRefs.current[r.id] = el;
                      }}
                      className={styles.detailsBtn}
                      aria-haspopup="dialog"
                      aria-label={`View details: ${r.studySetTitle || "Untitled"}${w ? `, ${w.date} ${w.time}` : ""}`}
                      onClick={() => openDetails(r.id)}
                    >
                      View Details
                      <Icon name="chevron" className={styles.btnIcon} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <section className={styles.stats} aria-label="Statistics from your saved quiz history">
          <div className={styles.stat}>
            <Icon name="chart" className={styles.statIcon} />
            <div>
              <h2 className={styles.statLabel}>Total Quizzes</h2>
              <p className={styles.statValue}>{total}</p>
            </div>
          </div>
          <div className={styles.stat}>
            <Icon name="trophy" className={styles.statIcon} />
            <div>
              <h2 className={styles.statLabel}>Average Score</h2>
              <p className={styles.statValue}>{average === null ? "No data" : `${average}%`}</p>
            </div>
          </div>
          <div className={styles.stat}>
            <Icon name="skull" className={styles.statIcon} />
            <div>
              <h2 className={styles.statLabel}>Best Score</h2>
              <p className={styles.statValue}>{best === null ? "No data" : `${best}%`}</p>
            </div>
          </div>
        </section>

        <footer className={styles.footer}>
          <Link href="/dashboard" className={styles.backBtn}>
            <Icon name="arrowLeft" className={styles.btnIcon} />
            Back to Archive
          </Link>
          <p className={styles.quote}>
            &ldquo;Knowledge never dies...
            <br />
            It only waits for you to return.&rdquo;
          </p>
        </footer>
      </main>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="history-dialog-title"
        onClose={onClosed}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {opened && (
          <div className={styles.dialogPaper}>
            <h2 id="history-dialog-title" className={styles.dialogTitle}>{opened.studySetTitle || "Untitled"}</h2>
            <p className={styles.dialogWhen}>
              {openedWhen ? `${openedWhen.date}, ${openedWhen.time}` : "Date unknown"}
            </p>
            <dl className={styles.dialogFacts}>
              <div>
                <dt>Final score</dt>
                <dd>{openedPct}%</dd>
              </div>
              <div>
                <dt>Correct</dt>
                <dd>{opened.correct}</dd>
              </div>
              <div>
                <dt>Incorrect</dt>
                <dd>{Math.max(0, opened.answered - opened.correct)}</dd>
              </div>
              <div>
                <dt>Questions answered</dt>
                <dd>{opened.answered}</dd>
              </div>
            </dl>
            <p className={styles.dialogNote}>
              The archive records the score of each attempt. Question-by-question results and weak topics are not
              recorded, so they cannot be shown here.
            </p>
            <button type="button" className={styles.detailsBtn} onClick={() => dialogRef.current?.close()}>
              Close
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
