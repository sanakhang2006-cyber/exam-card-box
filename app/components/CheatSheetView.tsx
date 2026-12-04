"use client";

import { useMemo, useRef, useState } from "react";
import { setSectionReviewed } from "../../lib/progress-store";
import type { StudySetEntry } from "../../lib/types";

export interface CheatSheetViewProps {
  entry: StudySetEntry;
  /** Saves the updated entry; the same save path the quiz uses. */
  onChange: (entry: StudySetEntry) => void;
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

export default function CheatSheetView({ entry, onChange }: CheatSheetViewProps) {
  const cheatSheet = entry.studySet.cheatSheet;
  const sections = cheatSheet.sections;
  const [query, setQuery] = useState("");
  // Latest entry, so two quick checkbox changes never build on a stale prop.
  const entryRef = useRef(entry);
  entryRef.current = entry;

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

  return (
    <article className="cheat-view" aria-labelledby="cheat-title">
      <div className="cheat-toolbar no-print">
        <button type="button" className="primary" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      <div className="cheat-search no-print">
        <label htmlFor="cheat-search">Search the cheat sheet</label>
        <input
          id="cheat-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search headings and bullets"
        />
      </div>
      <p className="cheat-progress no-print" aria-live="polite">
        {reviewed.size} of {sections.length} reviewed
      </p>

      <h3 id="cheat-title">{cheatSheet.title || "Cheat Sheet"}</h3>
      {patterns && matchCount === 0 && (
        <p className="cheat-empty no-print" role="status">
          No matches
        </p>
      )}
      <div className="cheat-grid">
        {sections.map((section, i) => (
          // Sections that do not match are hidden on screen only; print always shows the full sheet.
          <section key={i} className={matches[i] ? "cheat-section" : "cheat-section cheat-filtered-out"}>
            <h4 id={`cheat-h-${i}`}>
              <Highlight text={section.heading} pattern={patterns?.split ?? null} />
            </h4>
            <ul>
              {section.bullets.map((bullet, j) => (
                <li key={j}>
                  <Highlight text={bullet} pattern={patterns?.split ?? null} />
                </li>
              ))}
            </ul>
            <label className="cheat-reviewed no-print">
              <input
                type="checkbox"
                checked={reviewed.has(i)}
                onChange={(e) => toggle(i, e.target.checked)}
                aria-describedby={`cheat-h-${i}`}
              />
              Reviewed
            </label>
          </section>
        ))}
      </div>
    </article>
  );
}
