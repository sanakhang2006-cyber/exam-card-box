"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import ArchiveSidebar, { type ArchiveView } from "../archive/ArchiveSidebar";
import { setSectionReviewed } from "../../lib/progress-store";
import type { Section, StudySetEntry } from "../../lib/types";
import { Cobweb, EyeEmblem, SkullEmblem, WaxSeal } from "./cheat-ornaments";
import styles from "./cheat.module.css";

export interface CheatSheetViewProps {
  entry: StudySetEntry;
  /** Saves the updated entry; the same save path the quiz uses. */
  onChange: (entry: StudySetEntry) => void;
  /** Sidebar navigation to the other archive views. */
  onNavigate?: (view: ArchiveView) => void;
}

const DUST = Array.from({ length: 16 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${18 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));

/** Card art windows cycle through these files (verified real PNG files in public/art). */
const ART = ["/art/book.png", "/art/door.png", "/art/archivist.png"];

function roman(n: number): string {
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Wraps case-insensitive matches in <mark>. `pattern` has one capturing group, so matches land at odd indexes. */
function Highlight({ text, pattern }: { text: string; pattern: RegExp | null }) {
  if (!pattern) return <>{text}</>;
  const parts = text.split(pattern);
  return <>{parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part))}</>;
}

export default function CheatSheetView({ entry, onChange, onNavigate = () => {} }: CheatSheetViewProps) {
  const cheatSheet = entry.studySet.cheatSheet;
  const sections = cheatSheet.sections;
  const [query, setQuery] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // Latest entry, so two quick checkbox changes never build on a stale prop.
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const lastOpened = useRef<number | null>(null);

  const q = query.trim();
  const patterns = useMemo(() => {
    if (!q) return null;
    const escaped = escapeRegExp(q);
    return { test: new RegExp(escaped, "iu"), split: new RegExp(`(${escaped})`, "iu") };
  }, [q]);

  const matches = sections.map(
    (s) => !patterns || patterns.test.test(s.heading) || s.bullets.some((b) => patterns.test.test(b))
  );
  const matchCount = matches.filter(Boolean).length;
  // Only count indexes that still exist in this cheat sheet.
  const reviewed = new Set((entry.reviewedSections ?? []).filter((i) => i < sections.length));

  function toggle(index: number, checked: boolean) {
    const updated = setSectionReviewed(entryRef.current, index, checked);
    entryRef.current = updated;
    onChange(updated);
  }

  const studyTitle = entry.studySet.notes.title || cheatSheet.title || "Cheat Sheet";
  const sheetTitle = cheatSheet.title && cheatSheet.title !== studyTitle ? cheatSheet.title : null;

  // Checklist and details: derived from the real state and data only, never stored.
  const allDone = sections.length > 0 && reviewed.size === sections.length;
  const created = new Date(entry.studySet.createdAt);
  const createdLabel = Number.isNaN(created.getTime())
    ? null
    : created.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const words = sections.reduce(
    (n, s) => n + [s.heading, ...s.bullets].join(" ").split(/\s+/).filter(Boolean).length,
    0
  );
  const readMinutes = Math.max(1, Math.round(words / 200));

  // Clicking a checklist heading scrolls to and focuses its card. A card hidden by the
  // search is shown again first (the search is cleared), then focused.
  const pendingFocus = useRef<number | null>(null);
  function focusCard(i: number) {
    const el = cardRefs.current[i];
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    el.focus({ preventScroll: true });
  }
  function goToCard(i: number) {
    if (matches[i]) {
      focusCard(i);
      return;
    }
    pendingFocus.current = i;
    setQuery("");
  }
  useEffect(() => {
    const i = pendingFocus.current;
    if (i === null || q) return;
    pendingFocus.current = null;
    focusCard(i);
  }, [q]);

  // The large card opens as a modal <dialog>: focus is trapped and Escape closes it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && openIndex !== null && !dialog.open) dialog.showModal();
  }, [openIndex]);

  function open(i: number) {
    lastOpened.current = i;
    setOpenIndex(i);
  }
  function onDialogClosed() {
    setOpenIndex(null);
    const i = lastOpened.current;
    if (i !== null) cardRefs.current[i]?.focus();
  }
  function onCardClick(e: MouseEvent<HTMLElement>, i: number) {
    // The Reviewed stamp has its own action.
    if ((e.target as HTMLElement).closest("label")) return;
    open(i);
  }
  function onCardKey(e: KeyboardEvent<HTMLElement>, i: number) {
    if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      open(i);
    }
  }

  function cardContent(section: Section, i: number, inDialog: boolean) {
    const headingId = inDialog ? "cheat-dialog-h" : `cheat-h-${i}`;
    const Emblem = i % 2 === 0 ? SkullEmblem : EyeEmblem;
    return (
      <>
        <header className={styles.strip}>
          <span className={styles.numeral}>{roman(i + 1)}</span>
          <Emblem className={styles.emblem} eyeClass={styles.eyeDot} />
        </header>
        <div className={styles.art} aria-hidden="true">
          <Image src={ART[i % ART.length]} alt="" fill sizes={inDialog ? "40rem" : "20rem"} className={styles.artImg} />
        </div>
        <div className={styles.body}>
          <h2 id={headingId} className={styles.heading}>
            <Highlight text={section.heading} pattern={patterns?.split ?? null} />
          </h2>
          <ul className={styles.bullets}>
            {section.bullets.map((bullet, j) => (
              <li key={j}>
                <Highlight text={bullet} pattern={patterns?.split ?? null} />
              </li>
            ))}
          </ul>
        </div>
        <footer className={styles.foot}>
          <label className={styles.stamp}>
            <input
              type="checkbox"
              className={styles.stampInput}
              checked={reviewed.has(i)}
              onChange={(e) => toggle(i, e.target.checked)}
              aria-describedby={headingId}
            />
            <span className={styles.stampMark} aria-hidden="true" />
            <span>Reviewed</span>
          </label>
        </footer>
        {reviewed.has(i) && (
          <span className={styles.reviewedSeal} aria-hidden="true">
            REVIEWED
          </span>
        )}
      </>
    );
  }

  const openSection = openIndex !== null ? sections[openIndex] : null;

  return (
    <div className={styles.page}>
      <div className={styles.moon} aria-hidden="true" />
      <div className={`${styles.glow} ${styles.glowL}`} aria-hidden="true" />
      <div className={`${styles.glow} ${styles.glowR}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
      <div className={styles.dustLayer} aria-hidden="true">
        {DUST.map((p, i) => (
          <span key={i} className={styles.dust} style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties} />
        ))}
      </div>
      <div className={styles.vignette} aria-hidden="true" />
      <div className={styles.eyes} aria-hidden="true">
        <span />
        <span />
      </div>
      <div className={styles.failFlicker} aria-hidden="true" />

      <ArchiveSidebar current="cheat" hasActive onNavigate={onNavigate} />

      <main className={styles.main}>
        <Cobweb className={`${styles.cobweb} ${styles.cobwebL}`} />
        <Cobweb className={`${styles.cobweb} ${styles.cobwebR}`} />

        <div className={styles.toolbar}>
          <div className={styles.search}>
            <label htmlFor="cheat-search">Search the cheat sheet</label>
            <input
              id="cheat-search"
              className={styles.searchInput}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headings and bullets"
            />
          </div>
          <p className={styles.tag} aria-live="polite">
            {reviewed.size} of {sections.length} reviewed
          </p>
          <button type="button" className={styles.printBtn} onClick={() => window.print()}>
            Print / Save as PDF
          </button>
        </div>

        <header className={styles.sheetHead}>
          <h1 id="cheat-title" className={styles.title}>{studyTitle}</h1>
          {sheetTitle && <p className={styles.subtitle}>{sheetTitle}</p>}
        </header>

        <dl className={styles.details}>
          <div>
            <dt>Lecture</dt>
            <dd>{studyTitle}</dd>
          </div>
          {createdLabel && (
            <div>
              <dt>Generated</dt>
              <dd>
                <time dateTime={entry.studySet.createdAt}>{createdLabel}</time>
              </dd>
            </div>
          )}
          <div>
            <dt>Sections</dt>
            <dd>{sections.length}</dd>
          </div>
          <div>
            <dt>Read time</dt>
            <dd>about {readMinutes} min</dd>
          </div>
        </dl>

        {patterns && matchCount === 0 && (
          <p className={styles.empty} role="status">
            No matches
          </p>
        )}
        <div className={styles.wall}>
        <aside className={styles.checklist} aria-labelledby="checklist-title">
          <h2 id="checklist-title" className={styles.checkTitle}>THE LAST-MINUTE CHECKLIST</h2>
          {/* Every section is listed, even while a search hides some cards. */}
          <ul className={styles.checkList}>
            {sections.map((section, i) => (
              <li key={i} className={reviewed.has(i) ? `${styles.checkRow} ${styles.checkDone}` : styles.checkRow}>
                <label className={styles.checkHit}>
                  <input
                    type="checkbox"
                    className={styles.checkInput}
                    checked={reviewed.has(i)}
                    onChange={(e) => toggle(i, e.target.checked)}
                    aria-label={`Reviewed: ${section.heading}`}
                  />
                  <span className={styles.checkBox} aria-hidden="true" />
                </label>
                <button type="button" className={styles.checkLink} onClick={() => goToCard(i)}>
                  {section.heading}
                </button>
              </li>
            ))}
            <li className={allDone ? `${styles.checkRow} ${styles.checkFinal} ${styles.checkDone}` : `${styles.checkRow} ${styles.checkFinal}`}>
              <label className={styles.checkHit}>
                <input type="checkbox" className={styles.checkInput} checked={allDone} disabled readOnly />
                <span className={styles.checkBox} aria-hidden="true" />
                <span className={styles.checkFinalLabel}>Ready for Exam</span>
              </label>
            </li>
          </ul>
          <p className={styles.checkCount}>
            {reviewed.size} / {sections.length} Completed
          </p>
          <div
            className={styles.checkBar}
            role="progressbar"
            aria-label="Sections reviewed"
            aria-valuemin={0}
            aria-valuemax={sections.length}
            aria-valuenow={reviewed.size}
          >
            <span style={{ width: `${sections.length ? (reviewed.size / sections.length) * 100 : 0}%` }} />
          </div>
          {allDone && (
            <p className={styles.checkAll} role="status">
              All sections reviewed
            </p>
          )}
          <WaxSeal className={allDone ? `${styles.checkSeal} ${styles.checkSealLit}` : styles.checkSeal} />
        </aside>

        <p id="cheat-open-hint" className={styles.srOnly}>
          Press Enter or Space to open the card large.
        </p>
        <ol className={styles.grid} aria-labelledby="cheat-title">
          {sections.map((section, i) => (
            // Cards that do not match are hidden on screen only; print always shows the full sheet.
            <li
              key={i}
              className={matches[i] ? styles.slot : `${styles.slot} ${styles.filteredOut}`}
              style={{ "--i": i, "--hb": `${2.1 + (i % 5) * 0.37}s` } as CSSProperties}
            >
              <article
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className={reviewed.has(i) ? `${styles.card} ${styles.cardReviewed}` : styles.card}
                tabIndex={0}
                aria-labelledby={`cheat-h-${i}`}
                aria-describedby="cheat-open-hint"
                aria-haspopup="dialog"
                onClick={(e) => onCardClick(e, i)}
                onKeyDown={(e) => onCardKey(e, i)}
              >
                {cardContent(section, i, false)}
              </article>
            </li>
          ))}
        </ol>
        </div>
      </main>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="cheat-dialog-h"
        onClose={onDialogClosed}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {openSection && openIndex !== null && (
          <article
            className={
              reviewed.has(openIndex)
                ? `${styles.card} ${styles.dialogCard} ${styles.cardReviewed}`
                : `${styles.card} ${styles.dialogCard}`
            }
          >
            {cardContent(openSection, openIndex, true)}
            <button type="button" className={styles.dialogClose} onClick={() => dialogRef.current?.close()}>
              Close
            </button>
          </article>
        )}
      </dialog>
    </div>
  );
}
