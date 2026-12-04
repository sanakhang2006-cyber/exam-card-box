"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { selectDueCards, summarize } from "../../lib/quiz-engine";
import type { QuizSessionRecord, StudySetEntry } from "../../lib/types";
import { TIME_LIMIT_MS, answerCurrent, reviewableCount, type AnsweredQuestion, type Session } from "./quiz-session";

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
}

const BOXES = [1, 2, 3, 4, 5] as const;

function shuffle<T>(items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function BoxCounts({ entry }: { entry: StudySetEntry }) {
  const { byBox } = summarize(entry.boxState);
  return (
    <ul className="boxes" aria-label="Leitner boxes">
      {BOXES.map((b) => (
        <li key={b} className="box">
          <span className="box-label">Box {b}</span>
          <span className="box-count">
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
  return (
    <div role="region" aria-label="Answered question, read only">
      <p className="muted">
        Reviewing answered question {position} of {total} (read only). Card {q.number} of {cardCount}.
      </p>
      <p className="quiz-question">{q.question}</p>
      <div className="quiz-feedback">
        <p>
          <strong>{q.chosen === null ? "No answer (time ran out)." : wasCorrect ? "Correct." : "Incorrect."}</strong>
        </p>
        <p>Your answer: {q.chosen === null ? "No answer" : q.options[q.chosen]}</p>
        <p>Correct answer: {q.options[q.correctIndex]}</p>
        <p>{q.explanation}</p>
      </div>
    </div>
  );
}

export default function QuizView({ entry, onChange, onSessionComplete }: QuizViewProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [timed, setTimed] = useState(false);
  const [remainingMs, setRemainingMs] = useState(TIME_LIMIT_MS);
  // Index into session.history while reviewing; null shows the current question.
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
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

  // Idle: no session running.
  if (!session) {
    const nextNumber = entry.sessionNumber + 1;
    const due = selectDueCards(entry.boxState, nextNumber, entry.studySet.quizCards);
    const modeChoice = (
      <fieldset>
        <legend>Mode</legend>
        <label>
          <input type="radio" name="quiz-mode" checked={!timed} onChange={() => setTimed(false)} /> Untimed
        </label>{" "}
        <label>
          <input type="radio" name="quiz-mode" checked={timed} onChange={() => setTimed(true)} /> Timed (30 seconds per question)
        </label>
      </fieldset>
    );
    return (
      <section aria-label="Quiz">
        <h2>Quiz</h2>
        <BoxCounts entry={entry} />
        {due.length > 0 ? (
          <>
            <p>
              {due.length} {due.length === 1 ? "card is" : "cards are"} due in session {nextNumber}.
            </p>
            {modeChoice}
            <button className="primary" onClick={() => startSession(false)}>
              Start session
            </button>
          </>
        ) : (
          <>
            <p>No cards are due this session.</p>
            {modeChoice}
            <button className="primary" onClick={() => startSession(true)}>
              Study all cards
            </button>
          </>
        )}
      </section>
    );
  }

  if (session.finished) {
    return (
      <section aria-label="Quiz summary">
        <h2>Session complete</h2>
        <p role="status">
          Correct: {session.correct}. Incorrect: {session.incorrect}.
        </p>
        <BoxCounts entry={entry} />
        <button className="primary" onClick={() => setSession(null)}>
          Done
        </button>
      </section>
    );
  }

  const card = session.cards[session.index];
  const isLast = session.index === session.cards.length - 1;
  const timedOut = answered && session.selected === null;
  const wasCorrect = session.selected === card.correctIndex;
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));

  // Review browses answered questions only (never the one on screen).
  const reviewable = reviewableCount(session);
  const reviewed = reviewIndex !== null ? session.history[reviewIndex] : undefined;
  const canPrev = reviewIndex !== null ? reviewIndex > 0 : reviewable > 0;
  const canNext = reviewIndex !== null && reviewIndex + 1 < reviewable;

  return (
    <section aria-label="Quiz">
      <h2>Quiz</h2>
      <BoxCounts entry={entry} />

      <div role="group" aria-label="Review answered questions">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => setReviewIndex(reviewIndex !== null ? reviewIndex - 1 : reviewable - 1)}
        >
          Previous
        </button>{" "}
        <button type="button" disabled={!canNext} onClick={() => reviewIndex !== null && setReviewIndex(reviewIndex + 1)}>
          Next
        </button>{" "}
        {reviewing && (
          <button type="button" onClick={() => setReviewIndex(null)}>
            Back to current question
          </button>
        )}
      </div>

      {session.timed && !answered && (
        <p className="muted" role="timer">
          {reviewing ? `Current question: ${secondsLeft} s left` : `Time left: ${secondsLeft} s`}
        </p>
      )}

      {reviewed && reviewIndex !== null ? (
        <ReviewPanel q={reviewed} position={reviewIndex + 1} total={reviewable} cardCount={session.cards.length} />
      ) : (
        <>
          <p className="muted">
            Card {session.index + 1} of {session.cards.length}
          </p>
          <p className="quiz-question">{card.question}</p>
          <ol className="quiz-options" aria-label="Answer options">
            {card.options.map((opt, i) => {
              let cls = "quiz-option";
              if (answered && i === card.correctIndex) cls += " correct";
              else if (answered && i === session.selected) cls += " incorrect";
              return (
                <li key={i}>
                  <button
                    ref={i === 0 ? firstOptionRef : undefined}
                    className={cls}
                    disabled={answered}
                    onClick={() => answer(i)}
                    aria-label={`Option ${i + 1}: ${opt}`}
                  >
                    <span className="quiz-key">{i + 1}</span> {opt}
                  </button>
                </li>
              );
            })}
          </ol>
          {answered && (
            <div role="status" className="quiz-feedback">
              <p>
                <strong>{timedOut ? "Time is up. No answer was given." : wasCorrect ? "Correct!" : "Incorrect."}</strong>
              </p>
              <p>Correct answer: {card.options[card.correctIndex]}</p>
              <p>{card.explanation}</p>
              <button ref={nextRef} className="primary" onClick={next}>
                {isLast ? "Finish" : "Next card"}
              </button>
            </div>
          )}
          {!answered && <p className="muted">Press 1 to 4, or Tab to an option and press Enter.</p>}
        </>
      )}
    </section>
  );
}
