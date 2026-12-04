"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ArchiveSidebar, { type ArchiveView } from "../archive/ArchiveSidebar";
import { selectDueCards, summarize } from "../../lib/quiz-engine";
import type { QuizSessionRecord, StudySetEntry } from "../../lib/types";
import { TIME_LIMIT_MS, answerCurrent, reviewableCount, type AnsweredQuestion, type Session } from "./quiz-session";
import styles from "./quiz.module.css";

export interface QuizViewProps {
  entry: StudySetEntry;
  /**
   * Called with the updated entry whenever sessionNumber or boxState changes.
   * The parent must persist it (progress-store `save`) synchronously; it is
   * called after every answer, before the next card is shown (Req 5.10).
   */
  onChange: (entry: StudySetEntry) => void;
  /** Called once when a session with at least one answer reaches the summary screen. */
  onSessionComplete?: (record: QuizSessionRecord) => void;
  /** Sidebar navigation to the other archive views. */
  onNavigate?: (view: ArchiveView) => void;
}

const BOXES = [1, 2, 3, 4, 5] as const;
const LETTERS = ["A", "B", "C", "D"];
/** Length of the purely visual entrance transition; the session itself starts immediately. */
const ENTER_MS = 1200;

// Decorative candle glows placed around an ellipse, like a ring of candles (fixed values, no randomness).
const CANDLES = Array.from({ length: 22 }, (_, i) => {
  const t = (i / 22) * Math.PI * 2;
  return {
    x: `${50 + 44 * Math.cos(t)}%`,
    y: `${60 + 30 * Math.sin(t)}%`,
    d: `${1.6 + (i % 5) * 0.35}s`,
    delay: `${-((i * 7) % 10) / 10}s`,
    s: 0.7 + (i % 3) * 0.25,
  };
});
const DUST = Array.from({ length: 18 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${16 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));
const EMBERS = Array.from({ length: 10 }, (_, i) => ({
  x: `${10 + ((i * 37) % 80)}%`,
  d: `${7 + (i % 4) * 2}s`,
  delay: `${-((i * 3) % 9)}s`,
}));

function shuffle<T>(items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Leitner box counts drawn as five crypt drawers (real counts from summarize). */
function Drawers({ entry }: { entry: StudySetEntry }) {
  const { byBox } = summarize(entry.boxState);
  return (
    <ul className={styles.drawers} aria-label="Leitner boxes">
      {BOXES.map((b) => (
        <li key={b} className={styles.drawer}>
          <span className={styles.knob} aria-hidden="true" />
          <span className={styles.drawerLabel}>Box {b}</span>
          <span className={styles.drawerCount}>
            {byBox[b]} {byBox[b] === 1 ? "card" : "cards"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Read-only view of a question already answered in this session. */
function ReviewPanel({ q, position, total, cardCount }: { q: AnsweredQuestion; position: number; total: number; cardCount: number }) {
  const wasCorrect = q.chosen === q.correctIndex;
  const tone = q.chosen === null ? styles.fbTimeout : wasCorrect ? styles.fbCorrect : styles.fbWrong;
  return (
    <div role="region" aria-label="Answered question, read only">
      <p className={styles.hint}>
        Reviewing answered question {position} of {total} (read only). Card {q.number} of {cardCount}.
      </p>
      <p className={styles.question}>{q.question}</p>
      <div className={`${styles.feedback} ${tone}`}>
        <p className={styles.verdict}>
          {q.chosen === null ? "No answer (time ran out)." : wasCorrect ? "Correct." : "Incorrect."}
        </p>
        <p>Your answer: {q.chosen === null ? "No answer" : q.options[q.chosen]}</p>
        <p>Correct answer: {q.options[q.correctIndex]}</p>
        <p>{q.explanation}</p>
      </div>
    </div>
  );
}

export default function QuizView({ entry, onChange, onSessionComplete, onNavigate = () => {} }: QuizViewProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [timed, setTimed] = useState(false);
  const [remainingMs, setRemainingMs] = useState(TIME_LIMIT_MS);
  // Index into session.history while reviewing; null shows the current question.
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  // Visual only: plays the entrance veil over the quiz screen after ENTER THE ARENA.
  const [entering, setEntering] = useState(false);
  // Latest entry, so consecutive answers never build on a stale prop.
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const sessionIdRef = useRef(0);
  // "sessionId:index" of the last recorded question, set synchronously, so a click and a
  // timeout in the same moment can never both record the same question.
  const recordedRef = useRef<string | null>(null);
  // Session that already sent its History record (exactly one per finished session).
  const completedRef = useRef<number | null>(null);

  const studySetId = entry.studySet.id;
  useEffect(() => {
    setSession(null);
    setReviewIndex(null);
  }, [studySetId]);

  useEffect(() => {
    if (!entering) return;
    const id = window.setTimeout(() => setEntering(false), ENTER_MS);
    return () => window.clearTimeout(id);
  }, [entering]);

  const startSession = useCallback((all: boolean) => {
    const current = entryRef.current;
    const sessionNumber = current.sessionNumber + 1;
    const cards = all
      ? current.studySet.quizCards
      : selectDueCards(current.boxState, sessionNumber, current.studySet.quizCards);
    const updated = { ...current, sessionNumber };
    entryRef.current = updated;
    onChange(updated);
    sessionIdRef.current += 1;
    setReviewIndex(null);
    setRemainingMs(TIME_LIMIT_MS);
    setSession({
      id: sessionIdRef.current,
      cards: shuffle(cards),
      index: 0,
      answeredCurrent: false,
      selected: null,
      correct: 0,
      incorrect: 0,
      finished: cards.length === 0,
      timed,
      history: [],
    });
  }, [onChange, timed]);

  const current = session && !session.finished ? session.cards[session.index] : null;
  const answered = !!session && session.answeredCurrent;
  const reviewing = reviewIndex !== null;

  /** optionIndex null = the time ran out: recorded as incorrect with no selected option. */
  const answer = useCallback(
    (optionIndex: number | null) => {
      if (!session) return;
      const key = `${session.id}:${session.index}`;
      if (recordedRef.current === key) return;
      const result = answerCurrent(session, entryRef.current, optionIndex);
      if (!result) return;
      recordedRef.current = key;
      entryRef.current = result.entry;
      onChange(result.entry); // persist before the next card is shown
      setSession(result.session);
      if (optionIndex === null) setReviewIndex(null); // show the result of the timeout
    },
    [session, onChange]
  );
  const answerRef = useRef(answer);
  answerRef.current = answer;

  // Countdown: runs only while a timed question is unanswered. It stops on answer, on the
  // feedback and summary screens, and when the Quiz view is left (the component unmounts).
  const timing = !!session && session.timed && !session.finished && !session.answeredCurrent;
  const questionKey = session ? `${session.id}:${session.index}` : "";
  useEffect(() => {
    if (!timing) return;
    const deadline = Date.now() + TIME_LIMIT_MS;
    const id = window.setInterval(() => {
      const left = deadline - Date.now();
      if (left <= 0) {
        window.clearInterval(id);
        setRemainingMs(0);
        answerRef.current(null);
      } else {
        setRemainingMs(left);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [timing, questionKey]);

  const next = useCallback(() => {
    if (!session || session.finished || !session.answeredCurrent) return;
    setReviewIndex(null);
    const index = session.index + 1;
    if (index < session.cards.length) {
      setRemainingMs(TIME_LIMIT_MS);
      setSession({ ...session, index, answeredCurrent: false, selected: null });
      return;
    }
    if (completedRef.current !== session.id) {
      completedRef.current = session.id;
      const study = entryRef.current.studySet;
      onSessionComplete?.({
        id: crypto.randomUUID(),
        completedAt: new Date().toISOString(),
        studySetId: study.id,
        studySetTitle: study.notes.title || "Untitled",
        answered: session.correct + session.incorrect,
        correct: session.correct,
      });
    }
    setSession({ ...session, finished: true });
  }, [session, onSessionComplete]);

  // Number keys 1-4 answer; Enter on a focused option/button activates natively. Off while reviewing.
  useEffect(() => {
    if (!current || answered || reviewing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= "1" && e.key <= "4") {
        e.preventDefault();
        answer(Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, answered, reviewing, answer]);

  // Move focus so keyboard users can continue without the mouse (not while reviewing).
  useEffect(() => {
    if (reviewing) return;
    if (answered) nextRef.current?.focus();
    else if (current) firstOptionRef.current?.focus();
  }, [answered, current, reviewing]);

  function frame(content: ReactNode) {
    return (
      <div className={styles.page}>
        <div className={styles.bg} aria-hidden="true">
          <Image src="/art/bg-crypt.png" alt="" fill preload sizes="100vw" className={styles.bgImg} />
        </div>
        <div className={styles.glow} aria-hidden="true" />
        <div className={styles.candles} aria-hidden="true">
          {CANDLES.map((c, i) => (
            <span
              key={i}
              className={styles.candle}
              style={{ "--x": c.x, "--y": c.y, "--d": c.d, "--delay": c.delay, "--s": c.s } as CSSProperties}
            />
          ))}
        </div>
        <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
        <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
        <div className={styles.dustLayer} aria-hidden="true">
          {DUST.map((p, i) => (
            <span key={i} className={styles.dust} style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties} />
          ))}
        </div>
        <div className={styles.vignette} aria-hidden="true" />

        <ArchiveSidebar current="quiz" hasActive onNavigate={onNavigate} />
        <main className={styles.main}>{content}</main>
        {entering && <div className={styles.veil} aria-hidden="true" />}
      </div>
    );
  }

  // SCREEN 1: arena entrance (no session running).
  if (!session) {
    const nextNumber = entry.sessionNumber + 1;
    const due = selectDueCards(entry.boxState, nextNumber, entry.studySet.quizCards);
    const total = entry.studySet.quizCards.length;
    return frame(
      <section className={styles.entrance} aria-labelledby="arena-title">
        <h1 id="arena-title" className={styles.arenaTitle}>NIGHTMARE ARENA</h1>
        <p className={styles.kicker}>THE ARCHIVE HAS PREPARED YOUR FINAL CHALLENGE.</p>
        <p className={styles.tagline}>Your knowledge will determine your survival.</p>

        <div className={styles.infoPanel}>
          <dl className={styles.facts}>
            <div>
              <dt>LECTURE</dt>
              <dd>{entry.studySet.notes.title || "Untitled"}</dd>
            </div>
            <div>
              <dt>CARDS DUE</dt>
              <dd>{due.length}</dd>
            </div>
            <div>
              <dt>TOTAL CARDS</dt>
              <dd>{total}</dd>
            </div>
          </dl>
          <Drawers entry={entry} />

          <fieldset className={styles.modes}>
            <legend>Mode</legend>
            <label className={styles.mode}>
              <input type="radio" className={styles.modeInput} name="quiz-mode" checked={!timed} onChange={() => setTimed(false)} />
              <span>Untimed</span>
            </label>
            <label className={styles.mode}>
              <input type="radio" className={styles.modeInput} name="quiz-mode" checked={timed} onChange={() => setTimed(true)} />
              <span>Timed (30 seconds per question)</span>
            </label>
          </fieldset>

          <p id="arena-start-note" className={styles.startNote}>
            {due.length > 0
              ? `${due.length} ${due.length === 1 ? "card is" : "cards are"} due in session ${nextNumber}.`
              : "No cards are due this session. You will study all cards."}
          </p>
          <button
            type="button"
            className={styles.enterBtn}
            aria-describedby="arena-start-note"
            onClick={() => {
              setEntering(true);
              startSession(due.length === 0); // "Start session", or "Study all cards" when none are due
            }}
          >
            ENTER THE ARENA
          </button>
        </div>
      </section>
    );
  }

  // Summary screen.
  if (session.finished) {
    return frame(
      <section className={styles.summary} aria-label="Quiz summary">
        <div className={styles.summaryPanel}>
          <h2 className={styles.summaryTitle}>Session complete</h2>
          <p role="status" className={styles.summaryScore}>
            Correct: {session.correct}. Incorrect: {session.incorrect}.
          </p>
          <Drawers entry={entry} />
          <button type="button" className={styles.enterBtn} onClick={() => setSession(null)}>
            Done
          </button>
        </div>
      </section>
    );
  }

  // SCREEN 2: active quiz.
  const card = session.cards[session.index];
  const isLast = session.index === session.cards.length - 1;
  const timedOut = answered && session.selected === null;
  const wasCorrect = session.selected === card.correctIndex;
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const box = entry.boxState[card.id]?.box;
  const done = session.history.length;
  const total = session.cards.length;
  // The scene reacts only to the real answer state of the current question.
  const mood = answered ? (timedOut || !wasCorrect ? styles.sceneAlarm : styles.sceneCalm) : "";

  // Review browses answered questions only (never the one on screen).
  const reviewable = reviewableCount(session);
  const reviewed = reviewIndex !== null ? session.history[reviewIndex] : undefined;
  const canPrev = reviewIndex !== null ? reviewIndex > 0 : reviewable > 0;
  const canNext = reviewIndex !== null && reviewIndex + 1 < reviewable;

  return frame(
    <div className={`${styles.arena} ${entering ? styles.arenaEnter : ""}`}>
      <section className={styles.left} aria-label="Quiz">
        <div className={styles.parchment}>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Session progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-valuetext={`${done} of ${total} answered`}
          >
            <span style={{ height: `${total ? (done / total) * 100 : 0}%` }} />
          </div>

          <div className={styles.paper}>
            <div className={styles.meta}>
              <h1 className={styles.qNumber}>
                QUESTION {pad(session.index + 1)} / {pad(total)}
              </h1>
              {box !== undefined && <span className={styles.boxTag}>Leitner box {box}</span>}
              {session.timed && !answered && (
                <p className={styles.timer} role="timer">
                  {reviewing ? `Current question: ${secondsLeft} s left` : `Time left: ${secondsLeft} s`}
                </p>
              )}
            </div>

            {reviewed && reviewIndex !== null ? (
              <ReviewPanel q={reviewed} position={reviewIndex + 1} total={reviewable} cardCount={total} />
            ) : (
              <>
                <p className={styles.question}>{card.question}</p>
                <ol className={styles.options} aria-label="Answer options">
                  {card.options.map((opt, i) => {
                    let cls = styles.option;
                    if (answered && i === card.correctIndex) cls += ` ${styles.optCorrect}`;
                    else if (answered && i === session.selected) cls += ` ${styles.optWrong}`;
                    return (
                      <li key={i}>
                        <button
                          ref={i === 0 ? firstOptionRef : undefined}
                          className={cls}
                          disabled={answered}
                          onClick={() => answer(i)}
                          aria-label={`Option ${i + 1}: ${opt}`}
                        >
                          <span className={styles.optLetter}>{LETTERS[i]}</span>
                          <span className={styles.optText}>{opt}</span>
                          <span className={styles.optKey}>{i + 1}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {answered && (
                  <div
                    role="status"
                    className={`${styles.feedback} ${timedOut ? styles.fbTimeout : wasCorrect ? styles.fbCorrect : styles.fbWrong}`}
                  >
                    <p className={styles.verdict}>
                      {timedOut ? "Time is up. No answer was given." : wasCorrect ? "Correct!" : "Incorrect."}
                    </p>
                    <p>Correct answer: {card.options[card.correctIndex]}</p>
                    <p>{card.explanation}</p>
                    <button ref={nextRef} type="button" className={styles.nextBtn} onClick={next}>
                      {isLast ? "Finish" : "Next card"}
                    </button>
                  </div>
                )}
                {!answered && <p className={styles.hint}>Press 1 to 4 (A to D), or Tab to an option and press Enter.</p>}
              </>
            )}
          </div>
        </div>

        <div className={styles.reviewNav} role="group" aria-label="Review answered questions">
          <button
            type="button"
            className={styles.reviewBtn}
            disabled={!canPrev}
            onClick={() => setReviewIndex(reviewIndex !== null ? reviewIndex - 1 : reviewable - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className={styles.reviewBtn}
            disabled={!canNext}
            onClick={() => reviewIndex !== null && setReviewIndex(reviewIndex + 1)}
          >
            Next
          </button>
          {reviewing && (
            <button type="button" className={styles.reviewBtn} onClick={() => setReviewIndex(null)}>
              Back to current question
            </button>
          )}
        </div>
      </section>

      <div className={`${styles.scene} ${mood}`} aria-hidden="true">
        <span className={styles.wall} />
        <span className={styles.sceneGlow} />
        <picture className={styles.gatePicture}>
          <source media="(prefers-reduced-motion: reduce)" srcSet="/art/door.png" />
          <img src="/art/gate.gif" width={508} height={336} alt="" className={styles.gateImg} />
        </picture>
        <span className={styles.floorFog} />
        {EMBERS.map((e, i) => (
          <span key={i} className={styles.ember} style={{ "--x": e.x, "--d": e.d, "--delay": e.delay } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}
