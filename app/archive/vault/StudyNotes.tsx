"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { StudySetEntry } from "@/lib/types";
import styles from "../vault.module.css";
import { Compass, Emblem, InkDivider, Quill, WaxSeal } from "./ornaments";

const TILTS = [-3, 2, -1.5, 3, -2, 1.5];
const STRING_COLORS = ["#8e1b1b", "#1f6f6b", "#a8822e", "#5b2a6e"];

interface Pin {
  x: number;
  y: number;
}

export default function StudyNotes({ entry }: { entry: StudySetEntry }) {
  const sections = entry.studySet.notes.sections;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const boardRef = useRef<HTMLOListElement>(null);
  const sheetRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastOpened = useRef<number | null>(null);

  // Strings follow the real sheet positions, measured after layout and on every resize.
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      setPins(
        sheetRefs.current.slice(0, sections.length).map((el) =>
          el ? { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + 10 } : { x: 0, y: 0 }
        )
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    return () => ro.disconnect();
  }, [sections.length]);

  // Open the page as a modal dialog (focus is trapped and Escape closes it).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openIndex !== null && !dialog.open) dialog.showModal();
  }, [openIndex]);

  const setId = entry.studySet.id;
  useEffect(() => {
    dialogRef.current?.close();
    setOpenIndex(null);
  }, [setId]);

  function open(k: number) {
    lastOpened.current = k;
    setOpenIndex(k);
  }

  function onClosed() {
    setOpenIndex(null);
    const k = lastOpened.current;
    if (k !== null) sheetRefs.current[k]?.focus();
  }

  if (sections.length === 0) {
    return (
      <div className={styles.empty}>
        <h3>NO NOTES</h3>
        <p>This study set has no notes sections.</p>
      </div>
    );
  }

  const page = openIndex !== null ? sections[openIndex] : null;

  return (
    <div className={styles.desk}>
      <div className={styles.scrolls} aria-hidden="true">
        <span className={styles.scrollRoll} />
        <span className={styles.scrollRoll} />
      </div>
      <Quill className={styles.quill} />

      <div className={styles.map}>
        <Compass className={styles.compass} />
        <WaxSeal className={styles.mapSeal} />
        <h2 className={styles.cartouche}>{entry.studySet.notes.title || "Untitled"}</h2>
        <p className={styles.mapHint}>Choose a sheet to read the full section.</p>

        <div className={styles.boardWrap}>
          <svg className={styles.strings} aria-hidden="true">
            {pins.slice(1).map((p, k) => (
              <line
                key={k}
                x1={pins[k].x}
                y1={pins[k].y}
                x2={p.x}
                y2={p.y}
                stroke={STRING_COLORS[k % STRING_COLORS.length]}
                strokeWidth="2"
                strokeLinecap="round"
              />
            ))}
          </svg>
          <ol className={styles.board} ref={boardRef}>
            {sections.map((s, k) => (
              <li key={k}>
                <button
                  type="button"
                  ref={(el) => {
                    sheetRefs.current[k] = el;
                  }}
                  className={styles.sheet}
                  style={{ "--tilt": `${TILTS[k % TILTS.length]}deg` } as CSSProperties}
                  onClick={() => open(k)}
                  aria-haspopup="dialog"
                >
                  <span className={styles.pin} aria-hidden="true" />
                  <Emblem index={k} className={styles.sheetEmblem} />
                  <span className={styles.sheetTitle}>{s.heading}</span>
                  <span className={styles.sheetMeta}>
                    {s.bullets.length} {s.bullets.length === 1 ? "note" : "notes"}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className={styles.pageDialog}
        aria-labelledby="note-page-title"
        onClose={onClosed}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {page && openIndex !== null && (
          <div className={styles.pageShadow}>
            <article className={styles.notePage}>
              <WaxSeal className={styles.pageSeal} />
              <p className={styles.pageKicker}>
                Section {openIndex + 1} of {sections.length}
              </p>
              <h2 id="note-page-title" className={styles.pageTitle}>{page.heading}</h2>
              <InkDivider className={styles.inkDivider} />
              <ul className={styles.pageList}>
                {page.bullets.map((b, k) => (
                  <li key={k}>{b}</li>
                ))}
              </ul>
              <button type="button" className={styles.pageClose} onClick={() => dialogRef.current?.close()}>
                Close the page
              </button>
            </article>
          </div>
        )}
      </dialog>
    </div>
  );
}
