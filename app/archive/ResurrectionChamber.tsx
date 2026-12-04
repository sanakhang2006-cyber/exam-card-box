"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import type { StudySet, StudySetEntry } from "@/lib/types";
import styles from "./chamber.module.css";

// TODO: point to the Exam Cards page when it is built
export const EXAM_CARDS_HREF = "/archive?view=quiz";

/** Same limit as the server (lib/input-handler MAX_FILE_BYTES); not imported to keep jszip out of the browser bundle. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ACCEPT =
  ".pdf,.pptx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain";

export type Phase = "idle" | "reading" | "writing" | "done" | "error";
export type StudyView = "notes" | "quiz" | "cheat" | "history";

function extension(name: string): string {
  const m = /\.([^.]+)$/.exec(name.toLowerCase());
  return m ? m[1] : "";
}

/** .txt files are read in the browser and sent as text. */
export function isTextFile(file: File): boolean {
  return extension(file.name) === "txt";
}

/** Returns why a file cannot be used, or null if it is valid. */
export function fileProblem(file: File): string | null {
  if (!["pdf", "pptx", "txt"].includes(extension(file.name))) {
    return `${file.name}: unsupported file type. Supported types: PDF (.pdf), PowerPoint (.pptx) and text (.txt).`;
  }
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: file exceeds the 10 MB limit.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  return null;
}

function typeLabel(file: File): string {
  switch (extension(file.name)) {
    case "pdf":
      return "PDF document";
    case "pptx":
      return "PowerPoint presentation (.pptx)";
    case "txt":
      return "Plain text (.txt)";
    default:
      return file.type || "Unknown type";
  }
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/** Exam Cards link for one study set, built from the single EXAM_CARDS_HREF constant. */
function examCardsHref(setId: string): string {
  const [path, query = ""] = EXAM_CARDS_HREF.split("?");
  const params = new URLSearchParams(query);
  params.set("set", setId);
  return `${path}?${params.toString()}`;
}

const DUST = Array.from({ length: 22 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${16 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));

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
      return (<svg {...common}><path d="M4 20V10l8-6 8 6v10" /><path d="M9 20v-6h6v6" /></svg>);
    case "upload":
      return (<svg {...common}><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></svg>);
    case "notes":
      return (<svg {...common}><path d="M5 4h10l4 4v12H5z" /><path d="M9 12h6M9 16h6" /></svg>);
    case "quiz":
      return (<svg {...common}><path d="M6 3l12 0-2 9 2 9H6l2-9z" /><path d="M10 12h4" /></svg>);
    case "cheat":
      return (<svg {...common}><path d="M6 3h12v18l-6-4-6 4z" /></svg>);
    case "history":
      return (<svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>);
    case "menu":
      return (<svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
    case "file":
      return (<svg {...common}><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></svg>);
    default:
      return null;
  }
}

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

/** Live seconds counter while the request is running. */
function Elapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - startedAt) / 1000));
  return <span className={styles.elapsed}>{s} s</span>;
}

export interface ChamberResult {
  studySet: StudySet;
  truncated: boolean;
  seconds: number;
}

export interface ResurrectionChamberProps {
  corrupt: boolean;
  file: File | null;
  fileKey: number;
  onFile: (file: File | null) => void;
  text: string;
  onText: (text: string) => void;
  canSubmit: boolean;
  loading: boolean;
  phase: Phase;
  startedAt: number | null;
  error: string | null;
  onSubmit: () => void;
  result: ChamberResult | null;
  onNewSet: () => void;
  hasActive: boolean;
  onNavigate: (view: StudyView) => void;
  saved: StudySetEntry[];
  onOpenSet: (id: string) => void;
  onDelete: (studySet: StudySet) => void;
}

export default function ResurrectionChamber(props: ResurrectionChamberProps) {
  const {
    corrupt, file, fileKey, onFile, text, onText, canSubmit, loading, phase, startedAt,
    error, onSubmit, result, onNewSet, hasActive, onNavigate, saved, onOpenSet, onDelete,
  } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const problem = file ? fileProblem(file) : null;

  const nav: { label: string; icon: string; view?: StudyView; needsSet?: boolean }[] = [
    { label: "Dashboard", icon: "dashboard" },
    { label: "Resurrection Chamber", icon: "upload" },
    { label: "Exam Cards / Notes", icon: "notes", view: "notes", needsSet: true },
    { label: "Nightmare Quiz", icon: "quiz", view: "quiz", needsSet: true },
    { label: "Survival Cheat Sheet", icon: "cheat", view: "cheat", needsSet: true },
    { label: "History", icon: "history", view: "history" },
  ];

  function onDrag(e: DragEvent<HTMLDivElement>, over: boolean) {
    e.preventDefault();
    if (loading) return;
    if (!over && e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(over);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (loading) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onFile(dropped);
  }

  let status = "AWAITING SACRIFICE OF KNOWLEDGE";
  if (loading) status = "RESURRECTION IN PROGRESS";
  else if (phase === "done") status = "RESURRECTION COMPLETE";

  let progressText = "";
  if (phase === "reading") progressText = file ? "Reading your file..." : "Sending your text...";
  if (phase === "writing") progressText = "The archive is writing your notes, exam cards and cheat sheet...";

  return (
    <div className={styles.page}>
      <div className={styles.bgArt} aria-hidden="true">
        <Image src="/art/bg-crypt.png" alt="" fill preload sizes="100vw" className={styles.bgImg} />
      </div>
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
      <div className={styles.dustLayer} aria-hidden="true">
        {DUST.map((p, i) => (
          <span key={i} className={styles.dust} style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties} />
        ))}
      </div>
      <div className={styles.vignette} aria-hidden="true" />

      <aside className={styles.sidebar}>
        <div className={styles.brandRow}>
          <Link href="/" className={styles.brand}>THE HAUNTED ARCHIVE</Link>
          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={menuOpen}
            aria-controls="chamber-nav"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Icon name="menu" />
            <span className={styles.srOnly}>Menu</span>
          </button>
        </div>
        <nav id="chamber-nav" aria-label="Archive" className={`${styles.nav} ${menuOpen ? styles.navOpen : ""}`}>
          <ul>
            {nav.map((item) => {
              const content = (<><Icon name={item.icon} /><span>{item.label}</span></>);
              if (item.label === "Dashboard") {
                return (<li key={item.label}><Link href="/dashboard" className={styles.navItem}>{content}</Link></li>);
              }
              if (!item.view) {
                return (
                  <li key={item.label}>
                    <span className={`${styles.navItem} ${styles.navActive}`} aria-current="page">{content}</span>
                  </li>
                );
              }
              const view = item.view;
              return (
                <li key={item.label}>
                  <button
                    type="button"
                    className={styles.navItem}
                    disabled={loading || (item.needsSet && !hasActive)}
                    onClick={() => onNavigate(view)}
                  >
                    {content}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <main className={styles.main}>
        <header className={styles.header}>
          <p className={styles.status}>
            <span className={`${styles.dot} ${loading ? styles.dotBusy : ""}`} aria-hidden="true" />
            {status}
          </p>
          <h1 className={styles.title}>RESURRECTION CHAMBER</h1>
          <p className={styles.sub}>Bring your forgotten lectures back to life.</p>
          <p className={styles.intro}>
            Upload your lecture material. The archive will extract its knowledge and prepare it for your next examination.
          </p>
        </header>

        {corrupt && (<p className={styles.notice} role="status">Saved data could not be read; starting fresh.</p>)}

        {phase === "done" && result ? (
          <section aria-labelledby="result-heading" className={styles.result}>
            <h2 id="result-heading" className={styles.resultTitle}>YOUR KNOWLEDGE HAS BEEN RESURRECTED</h2>
            <p className={styles.resultMeta}>
              &ldquo;{result.studySet.notes.title || "Untitled"}&rdquo; was saved to the archive in {result.seconds} s.
            </p>
            {result.truncated && (
              <p className={styles.notice} role="status">
                Your text was longer than 30000 characters and was truncated to 30000 characters.
              </p>
            )}
            <ol className={styles.resultCards}>
              <li className={`${styles.resultCard} ${styles.frame}`}>
                <Corners />
                <span className={styles.resultNum}>01</span>
                <h3>RESURRECTED NOTES</h3>
                <p>{result.studySet.notes.sections.length} sections</p>
                <button type="button" className={styles.btn} onClick={() => onNavigate("notes")}>VIEW NOTES</button>
              </li>
              <li className={`${styles.resultCard} ${styles.frame}`}>
                <Corners />
                <span className={styles.resultNum}>02</span>
                <h3>EXAM CARDS</h3>
                <p>{result.studySet.quizCards.length} cards</p>
                {/* Plain link: /archive reads its address only when the page loads. */}
                <a className={styles.btn} href={examCardsHref(result.studySet.id)}>EXPLORE CARDS</a>
              </li>
              <li className={`${styles.resultCard} ${styles.frame}`}>
                <Corners />
                <span className={styles.resultNum}>03</span>
                <h3>SURVIVAL CHEAT SHEET</h3>
                <p>{result.studySet.cheatSheet.sections.length} sections</p>
                <button type="button" className={styles.btn} onClick={() => onNavigate("cheat")}>VIEW CHEAT SHEET</button>
              </li>
            </ol>
            <button type="button" className={styles.ghostBtn} onClick={onNewSet}>Resurrect another lecture</button>
          </section>
        ) : (
          <div className={styles.workspace}>
            <section aria-labelledby="offer-heading" className={`${styles.uploadPanel} ${styles.frame}`}>
              <Corners />
              <div
                className={`${styles.dropzone} ${dragOver ? styles.dragOver : ""} ${loading ? styles.dropBusy : ""}`}
                onDragEnter={(e) => onDrag(e, true)}
                onDragOver={(e) => onDrag(e, true)}
                onDragLeave={(e) => onDrag(e, false)}
                onDrop={onDrop}
              >
                <Icon name="upload" />
                <h2 id="offer-heading" className={styles.dropTitle}>OFFER YOUR KNOWLEDGE TO THE ARCHIVE</h2>
                <p className={styles.dropHint}>Drag a PDF, PowerPoint (.pptx) or text (.txt) file here. Maximum 10 MB.</p>
                <input
                  key={fileKey}
                  ref={inputRef}
                  id="chamber-file"
                  type="file"
                  accept={ACCEPT}
                  className={styles.srOnly}
                  disabled={loading}
                  onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                />
                <button type="button" className={styles.browse} disabled={loading} onClick={() => inputRef.current?.click()}>
                  Browse Files
                </button>
              </div>

              {file && (
                <div className={`${styles.fileInfo} ${problem ? styles.fileBad : ""}`}>
                  <Icon name="file" />
                  <dl>
                    <div><dt>Name</dt><dd>{file.name}</dd></div>
                    <div><dt>Size</dt><dd>{formatBytes(file.size)}</dd></div>
                    <div><dt>Type</dt><dd>{typeLabel(file)}</dd></div>
                  </dl>
                  <button type="button" className={styles.ghostBtn} disabled={loading} onClick={() => onFile(null)}>Remove</button>
                </div>
              )}
              {problem && (<p className={styles.error} role="alert">{problem}</p>)}

              <label className={styles.pasteLabel} htmlFor="chamber-text">Or paste your lecture text</label>
              <textarea
                id="chamber-text"
                className={styles.paste}
                value={text}
                disabled={loading}
                onChange={(e) => onText(e.target.value)}
                placeholder="Paste at least 200 characters of lecture notes..."
              />
              {file && text.trim() && (<p className={styles.hint}>A file is selected, so the file will be used instead of the pasted text.</p>)}

              {loading && startedAt !== null && (
                <div className={styles.progress}>
                  <span className={styles.spinner} aria-hidden="true" />
                  <span role="status">{progressText}</span>
                  <Elapsed startedAt={startedAt} />
                </div>
              )}

              {error && !loading && (
                <div className={styles.errorBox} role="alert">
                  <p>{error}</p>
                  <button type="button" className={styles.ghostBtn} disabled={!canSubmit} onClick={onSubmit}>RETRY</button>
                </div>
              )}

              <button type="button" className={styles.initiate} disabled={!canSubmit} aria-busy={loading} onClick={onSubmit}>
                INITIATE RESURRECTION
              </button>
            </section>

            <figure className={`${styles.tome} ${styles.frame}`}>
              <Corners />
              <span className={styles.tomeGlow} aria-hidden="true" />
              <picture className={styles.tomePicture}>
                <source media="(prefers-reduced-motion: reduce)" srcSet="/art/book.png" />
                <img src="/art/book.gif" width={439} height={390} alt="An ancient grimoire glowing with red and teal light" className={styles.tomeImg} />
              </picture>
              <figcaption className={styles.tomeCaption}>The grimoire awaits your lecture.</figcaption>
            </figure>
          </div>
        )}

        {saved.length > 0 && (
          <section aria-labelledby="saved-heading" className={styles.saved}>
            <h2 id="saved-heading" className={styles.sectionTitle}>PREVIOUSLY RESURRECTED</h2>
            <ul className={styles.savedList}>
              {saved.map(({ studySet }) => (
                <li key={studySet.id} className={styles.savedItem}>
                  <span className={styles.savedTitle}>
                    {studySet.notes.title || "Untitled"}{" "}
                    <span className={styles.savedDate}>({new Date(studySet.createdAt).toLocaleDateString()})</span>
                  </span>
                  <span className={styles.savedActions}>
                    <button type="button" className={styles.ghostBtn} disabled={loading} onClick={() => onOpenSet(studySet.id)}>Open</button>
                    <button type="button" className={styles.dangerBtn} disabled={loading} onClick={() => onDelete(studySet)}>Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
