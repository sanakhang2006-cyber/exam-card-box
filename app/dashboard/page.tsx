"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { summarize } from "@/lib/quiz-engine";
import { getCardsDueCount, getQuizzesCompleted, load } from "@/lib/progress-store";
import type { StoredData } from "@/lib/types";
import styles from "./dashboard.module.css";

type ArchiveView = "input" | "notes" | "quiz" | "cheat" | "history";

/** Link into the existing app at /archive, optionally for one study set. */
function archiveHref(view: ArchiveView, setId?: string | null): string {
  const params = new URLSearchParams({ view });
  if (setId) params.set("set", setId);
  return `/archive?${params.toString()}`;
}

const DUST = Array.from({ length: 28 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${16 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));

const BOXES = [1, 2, 3, 4, 5] as const;

const EYES = [
  { top: "14%", left: "1.5%", d: "7s", delay: "-1s", s: 1 },
  { top: "78%", left: "3%", d: "11s", delay: "-4s", s: 0.8 },
  { top: "9%", left: "94%", d: "9s", delay: "-6s", s: 0.9 },
  { top: "86%", left: "92%", d: "13s", delay: "-2s", s: 1.1 },
];

/* ---------- Small inline SVG icons (no external assets) ---------- */
function Icon({ name }: { name: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <path d="M4 20V10l8-6 8 6v10" />
          <path d="M9 20v-6h6v6" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M12 16V4" />
          <path d="M7 9l5-5 5 5" />
          <path d="M4 20h16" />
        </svg>
      );
    case "notes":
      return (
        <svg {...common}>
          <path d="M5 4h10l4 4v12H5z" />
          <path d="M9 12h6M9 16h6" />
        </svg>
      );
    case "quiz":
      return (
        <svg {...common}>
          <path d="M6 3l12 0-2 9 2 9H6l2-9z" />
          <path d="M10 12h4" />
        </svg>
      );
    case "cheat":
      return (
        <svg {...common}>
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
      );
    case "history":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l3 2" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z" />
          <path d="M10 21h4" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    default:
      return null;
  }
}

/* ---------- Artwork (public/art, verified PNG files) ---------- */
const ART = {
  crypt: { src: "/art/bg-crypt.png", width: 1672, height: 941 },
  book: { src: "/art/book.png", width: 1536, height: 1024 },
  door: { src: "/art/door.png", width: 1672, height: 941 },
  archivist: { src: "/art/archivist.png", width: 1145, height: 1374 },
} as const;

/** Animated versions of the card art (public/art, verified GIF files). */
const GIF = {
  door: { src: "/art/gate.gif", width: 508, height: 336 },
  book: { src: "/art/book.gif", width: 439, height: 390 },
  archivist: { src: "/art/archivist.gif", width: 439, height: 390 },
} as const;

/** Banner artwork at the top of a feature card: the GIF, or the still PNG with reduced motion on. */
function CardArt({ art, alt, focus }: { art: keyof typeof GIF; alt: string; focus: string }) {
  const g = GIF[art];
  return (
    <div className={styles.cardArt}>
      <picture className={styles.cardPicture}>
        <source media="(prefers-reduced-motion: reduce)" srcSet={ART[art].src} />
        <img
          src={g.src}
          width={g.width}
          height={g.height}
          alt={alt}
          loading="lazy"
          className={styles.cardImg}
          style={{ objectPosition: focus }}
        />
      </picture>
    </div>
  );
}

/** Blood drip running down from the top edge of a card. */
function BloodDrip() {
  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" className={styles.drip} aria-hidden="true">
      <path
        d="M0 0h200v6q-8 2-10 10q-2 6-5 0q-3-10-12-8q-12 2-14 14q-3 14-6 0q-2-12-14-12h-30q-10 0-12 8q-2 8-5 0q-3-8-14-8H40q-8 0-10 18q-2 16-6 0q-3-16-12-16H0z"
        fill="#5c0000"
      />
      <circle className={styles.dropFall} cx="27" cy="30" r="2.4" fill="#7a0000" />
    </svg>
  );
}

function Cobweb({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${styles.cobweb} ${side === "left" ? styles.cobwebLeft : styles.cobwebRight}`}
      aria-hidden="true"
    >
      <g fill="none" stroke="rgba(232,220,192,0.22)" strokeWidth="0.8">
        <path d="M0 0L100 8M0 0L80 45M0 0L45 80M0 0L8 100" />
        <path d="M24 2Q20 12 19 19Q12 20 2 24" />
        <path d="M48 4Q40 24 37 37Q24 40 4 48" />
        <path d="M74 6Q60 36 55 55Q36 60 6 74" />
      </g>
    </svg>
  );
}

/** Centerpiece: the floating grimoire with the selected study set's title. */
function CenterBook({ title }: { title: string | null }) {
  return (
    <figure className={styles.bookStage}>
      <span className={styles.bookGlow} aria-hidden="true" />
      <Image
        src={ART.book.src}
        width={ART.book.width}
        height={ART.book.height}
        alt="An ancient grimoire glowing with red and teal light"
        sizes="(max-width: 860px) 90vw, 30vw"
        className={styles.bookImg}
      />
      <figcaption className={styles.bookCaption}>
        <span className={styles.bookLabel}>Selected tome</span>
        <span className={styles.bookTitle}>{title ?? "No study set selected"}</span>
      </figcaption>
    </figure>
  );
}

/** The Archivist artwork with a red glow behind it and glowing eyes. */
function ArchivistFigure() {
  return (
    <div className={styles.archivistStage}>
      <Image
        src={ART.archivist.src}
        width={ART.archivist.width}
        height={ART.archivist.height}
        alt="The Archivist, a hooded skeletal figure holding a red candle"
        sizes="(max-width: 860px) 70vw, 16rem"
        className={styles.archivistImg}
      />
      <span className={`${styles.eyeGlow} ${styles.eyeL}`} aria-hidden="true" />
      <span className={`${styles.eyeGlow} ${styles.eyeR}`} aria-hidden="true" />
    </div>
  );
}

/** Small framed portrait: a crop of the Archivist's face. */
function Portrait() {
  return (
    <div className={styles.portrait}>
      <Image
        src={ART.archivist.src}
        width={ART.archivist.width}
        height={ART.archivist.height}
        alt="Portrait of the Archivist"
        sizes="12rem"
        loading="eager"
        className={styles.portraitImg}
      />
    </div>
  );
}

/** Four diamond corner pieces for the gothic frames. */
function Corners() {
  return (
    <>
      <span className={`${styles.corner} ${styles.tl}`} aria-hidden="true" />
      <span className={`${styles.corner} ${styles.tr}`} aria-hidden="true" />
      <span className={`${styles.corner} ${styles.bl}`} aria-hidden="true" />
      <span className={`${styles.corner} ${styles.br}`} aria-hidden="true" />
    </>
  );
}

interface FeatureCardProps {
  title: string;
  text: string;
  button: string;
  href: string;
  art: ReactNode;
  tone: "red" | "teal";
  drip?: boolean;
}

function FeatureCard({ title, text, button, href, art, tone, drip }: FeatureCardProps) {
  return (
    <article className={`${styles.feature} ${styles.frame} ${tone === "teal" ? styles.toneTeal : styles.toneRed}`}>
      <Corners />
      {drip && <BloodDrip />}
      {art}
      <h3>{title}</h3>
      <p>{text}</p>
      <Link className={styles.btn} href={href}>
        {button}
      </Link>
    </article>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<StoredData | null>(null);
  const [corrupt, setCorrupt] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [today, setToday] = useState("");
  const pageRef = useRef<HTMLDivElement>(null);

  // Lantern position is written to CSS variables directly, so moving the mouse never re-renders.
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || reduced.matches) return;
    const move = (e: PointerEvent) => {
      el.style.setProperty("--lx", `${e.clientX}px`);
      el.style.setProperty("--ly", `${e.clientY}px`);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // localStorage and the current date are only read in the browser, after mount.
  useEffect(() => {
    const result = load();
    setData(result.data);
    setCorrupt(result.corrupt);
    setSelectedId(result.data.studySets[0]?.studySet.id ?? null);
    setToday(
      new Date().toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    );
  }, []);

  const sets = data?.studySets ?? [];
  const selected = sets.find((e) => e.studySet.id === selectedId) ?? null;
  const dueCount = data ? getCardsDueCount(data) : 0;
  const quizzes = data ? getQuizzesCompleted(data) : 0;
  const mastered = sets.reduce((n, e) => n + summarize(e.boxState).byBox[5], 0);
  const totalCards = sets.reduce((n, e) => n + e.studySet.quizCards.length, 0);
  const drawers = selected ? summarize(selected.boxState).byBox : null;
  const drawerMax = selected ? Math.max(1, selected.studySet.quizCards.length) : 1;

  const nav: { label: string; icon: string; href: string; active?: boolean }[] = [
    { label: "Dashboard", icon: "dashboard", href: "/dashboard", active: true },
    { label: "Resurrection Chamber", icon: "upload", href: archiveHref("input") },
    { label: "Exam Cards / Notes", icon: "notes", href: archiveHref("notes", selectedId) },
    { label: "Nightmare Quiz", icon: "quiz", href: archiveHref("quiz", selectedId) },
    { label: "Survival Cheat Sheet", icon: "cheat", href: archiveHref("cheat", selectedId) },
    { label: "History", icon: "history", href: archiveHref("history") },
  ];

  // Bars show each value as a share of its natural total (real data only).
  const stats = [
    { label: "Study Sets", icon: "notes", value: sets.length, max: Math.max(sets.length, 1) },
    { label: "Cards Due", icon: "bell", value: dueCount, max: Math.max(totalCards, 1) },
    { label: "Mastered", icon: "star", value: mastered, max: Math.max(totalCards, 1) },
    { label: "Quizzes Completed", icon: "quiz", value: quizzes, max: Math.max(quizzes, 1) },
  ];

  const tip = dueCount > 0 ? `The dead are waiting. Cards due: ${dueCount}` : "The archive is quiet... for now.";

  return (
    <div className={styles.page} ref={pageRef}>
      <div className={styles.bgArt} aria-hidden="true">
        <Image src={ART.crypt.src} alt="" fill preload sizes="100vw" className={styles.bgImg} />
      </div>
      <div className={styles.eerie} aria-hidden="true" />
      <div className={styles.candlelight} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
      <div className={styles.dustLayer} aria-hidden="true">
        {DUST.map((p, i) => (
          <span
            key={i}
            className={styles.dust}
            style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties}
          />
        ))}
      </div>

      <div className={styles.vignette} aria-hidden="true" />
      <div className={styles.eyesLayer} aria-hidden="true">
        {EYES.map((e, i) => (
          <span
            key={i}
            className={styles.eyes}
            style={{ top: e.top, left: e.left, "--d": e.d, "--delay": e.delay, "--s": e.s } as CSSProperties}
          >
            <span />
            <span />
          </span>
        ))}
      </div>
      <div className={styles.lantern} aria-hidden="true" />
      <div className={styles.failFlicker} aria-hidden="true" />
      <div className={styles.grain} aria-hidden="true" />

      <aside className={styles.sidebar}>
        <div className={styles.brandRow}>
          <Link href="/" className={styles.brand}>
            THE HAUNTED ARCHIVE
          </Link>
          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={menuOpen}
            aria-controls="dash-nav"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Icon name="menu" />
            <span className={styles.srOnly}>Menu</span>
          </button>
        </div>
        <nav id="dash-nav" aria-label="Archive" className={`${styles.nav} ${menuOpen ? styles.navOpen : ""}`}>
          <ul>
            {nav.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  className={`${styles.navItem} ${item.active ? styles.navActive : ""}`}
                  aria-current={item.active ? "page" : undefined}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <main className={styles.main}>
        <Cobweb side="left" />
        <Cobweb side="right" />
        <header className={styles.header}>
          <div className={styles.titleBlock}>
            <Portrait />
            <div>
              <h1 className={styles.title}>WELCOME BACK, ARCHIVIST</h1>
              <p className={styles.sub}>Your forgotten knowledge awaits resurrection.</p>
            </div>
          </div>
          <div className={styles.headerMeta}>
            <p className={styles.date}>{today}</p>
            <p className={styles.online}>
              <span className={styles.pulse} aria-hidden="true" />
              ARCHIVE SYSTEM ONLINE
            </p>
            <Link
              href={archiveHref("quiz", selectedId)}
              className={styles.bell}
              aria-label={`${dueCount} ${dueCount === 1 ? "card" : "cards"} due. Open the quiz.`}
            >
              <Icon name="bell" />
              <span className={`${styles.badge} ${dueCount > 0 ? styles.badgeDue : ""}`}>{dueCount}</span>
            </Link>
          </div>
        </header>

        {corrupt && (
          <p className={styles.notice} role="status">
            Saved data could not be read; starting fresh.
          </p>
        )}

        <section aria-label="Archive statistics" className={styles.stats}>
          {stats.map((s) => (
            <div key={s.label} className={`${styles.stat} ${styles.frame}`}>
              <Corners />
              <span className={styles.statIcon} aria-hidden="true">
                <Icon name={s.icon} />
              </span>
              <span className={styles.statBody}>
                <span className={styles.statLabel}>{s.label}</span>
                <span className={styles.statValue}>{s.value}</span>
                <span className={styles.bar} aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (s.value / s.max) * 100)}%` }} />
                </span>
              </span>
            </div>
          ))}
        </section>

        <section aria-label="Chambers" className={styles.features}>
          <FeatureCard
            title="RESURRECTION CHAMBER"
            text="Bring forgotten lectures back to life."
            button="UPLOAD LECTURE"
            href={archiveHref("input")}
            art={<CardArt art="door" alt="A sealed crypt door glowing red between two hooded statues" focus="50% 45%" />}
            tone="red"
          />
          <FeatureCard
            title="MEMORY VAULT"
            text="Explore your resurrected notes and exam cards."
            button="OPEN MEMORY VAULT"
            href={archiveHref("notes", selectedId)}
            art={<CardArt art="book" alt="An ancient grimoire wrapped in red and teal light" focus="50% 50%" />}
            tone="teal"
          />
          <FeatureCard
            title="NIGHTMARE ARENA"
            text="Challenge yourself and test your knowledge."
            button="ENTER THE ARENA"
            href={archiveHref("quiz", selectedId)}
            art={<CardArt art="archivist" alt="The Archivist's skull face lit by a red candle" focus="50% 30%" />}
            tone="red"
            drip
          />
        </section>

        <div className={styles.lower}>
          <section aria-labelledby="recent-heading" className={styles.recent}>
            <h2 id="recent-heading">RECENTLY RESURRECTED</h2>
            {data && sets.length === 0 ? (
              <div className={styles.empty}>
                <h3>THE ARCHIVE IS WAITING</h3>
                <p>Your first lecture has not been resurrected yet.</p>
                <Link className={styles.btn} href={archiveHref("input")}>
                  INITIATE RESURRECTION
                </Link>
              </div>
            ) : (
              <ul className={styles.setList}>
                {sets.map(({ studySet }) => (
                  <li
                    key={studySet.id}
                    className={`${styles.setCard} ${studySet.id === selectedId ? styles.setSelected : ""}`}
                  >
                    <h3>{studySet.notes.title || "Untitled"}</h3>
                    <p className={styles.setMeta}>
                      {studySet.createdAt && (
                        <>Saved {new Date(studySet.createdAt).toLocaleDateString()} · </>
                      )}
                      {studySet.quizCards.length} {studySet.quizCards.length === 1 ? "card" : "cards"}
                    </p>
                    <div className={styles.setActions}>
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        aria-pressed={studySet.id === selectedId}
                        onClick={() => setSelectedId(studySet.id)}
                      >
                        Show drawers
                      </button>
                      <Link className={styles.btnSmall} href={archiveHref("notes", studySet.id)}>
                        Open
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="tome-heading" className={`${styles.centerpiece} ${styles.frame}`}>
            <Corners />
            <h2 id="tome-heading">THE GRIMOIRE</h2>
            <CenterBook title={selected ? selected.studySet.notes.title || "Untitled" : null} />
          </section>

          <div className={styles.side}>
          <aside aria-labelledby="crypt-heading" className={`${styles.crypt} ${styles.frame}`}>
            <Corners />
            <h2 id="crypt-heading">CRYPT DRAWERS</h2>
            <ol className={styles.drawers}>
              {BOXES.map((b) => {
                const count = drawers ? drawers[b] : 0;
                return (
                  <li key={b} className={styles.drawer}>
                    <span className={styles.knob} aria-hidden="true" />
                    <span className={styles.drawerLabel}>Drawer {b}</span>
                    <span className={styles.drawerFill} aria-hidden="true">
                      <span style={{ width: `${(count / drawerMax) * 100}%` }} />
                    </span>
                    <span className={styles.drawerCount}>
                      {count} {count === 1 ? "card" : "cards"}
                    </span>
                  </li>
                );
              })}
            </ol>
          </aside>

          <aside aria-labelledby="archivist-heading" className={`${styles.archivist} ${styles.frame}`}>
            <Corners />
            <h2 id="archivist-heading">THE ARCHIVIST</h2>
            <div className={styles.archivistStage}>
              <ArchivistFigure />
            </div>
            <p className={styles.speech} role="status">
              {tip}
            </p>
          </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
