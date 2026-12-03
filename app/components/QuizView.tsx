"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { recordAnswer, selectDueCards, summarize } from "../../lib/quiz-engine";
import type { QuizCard, QuizSessionRecord, StudySetEntry } from "../../lib/types";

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

interface Session {
  cards: QuizCard[];
  index: number;
  selected: number | null; // chosen option index once answered
  correct: number;
  incorrect: number;
  finished: boolean;
}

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

export default function QuizView({ entry, onChange, onSessionComplete }: QuizViewProps) {
  const [session, setSession] = useState<Session | null>(null);
  // Latest entry, so consecutive answers never build on a stale prop.
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);

  const studySetId = entry.studySet.id;
  useEffect(() => {
    setSession(null);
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
    setSession({
      cards: shuffle(cards),
      index: 0,
      selected: null,
      correct: 0,
      incorrect: 0,
      finished: cards.length === 0,
    });
  }, [onChange]);

  const current = session && !session.finished ? session.cards[session.index] : null;
  const answered = session?.selected !== null && session?.selected !== undefined;

  const answer = useCallback(
    (optionIndex: number) => {
      if (!session || session.finished || session.selected !== null) return;
      const card = session.cards[session.index];
      const isCorrect = optionIndex === card.correctIndex;
      const updated = {
        ...entryRef.current,
        boxState: recordAnswer(entryRef.current.boxState, card.id, isCorrect),
      };
      entryRef.current = updated;
      onChange(updated); // persist before the next card is shown
      setSession({
        ...session,
        selected: optionIndex,
        correct: session.correct + (isCorrect ? 1 : 0),
        incorrect: session.incorrect + (isCorrect ? 0 : 1),
      });
    },
    [session, onChange]
  );

  const next = useCallback(() => {
    if (!session || session.selected === null) return;
    const index = session.index + 1;
    if (index < session.cards.length) {
      setSession({ ...session, index, selected: null });
      return;
    }
    const study = entryRef.current.studySet;
    onSessionComplete?.({
      id: crypto.randomUUID(),
      completedAt: new Date().toISOString(),
      studySetId: study.id,
      studySetTitle: study.notes.title || "Untitled",
      answered: session.correct + session.incorrect,
      correct: session.correct,
    });
    setSession({ ...session, finished: true });
  }, [session, onSessionComplete]);

  // Number keys 1-4 answer; Enter on a focused option/button activates natively.
  useEffect(() => {
    if (!current || answered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= "1" && e.key <= "4") {
        e.preventDefault();
        answer(Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, answered, answer]);

  // Move focus so keyboard users can continue without the mouse.
  useEffect(() => {
    if (answered) nextRef.current?.focus();
    else if (current) firstOptionRef.current?.focus();
  }, [answered, current]);

  // Idle: no session running.
  if (!session) {
    const nextNumber = entry.sessionNumber + 1;
    const due = selectDueCards(entry.boxState, nextNumber, entry.studySet.quizCards);
    return (
      <section aria-label="Quiz">
        <h2>Quiz</h2>
        <BoxCounts entry={entry} />
        {due.length > 0 ? (
          <>
            <p>
              {due.length} {due.length === 1 ? "card is" : "cards are"} due in session {nextNumber}.
            </p>
            <button className="primary" onClick={() => startSession(false)}>
              Start session
            </button>
          </>
        ) : (
          <>
            <p>No cards are due this session.</p>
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
  const wasCorrect = session.selected === card.correctIndex;

  return (
    <section aria-label="Quiz">
      <h2>Quiz</h2>
      <BoxCounts entry={entry} />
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
            <strong>{wasCorrect ? "Correct!" : "Incorrect."}</strong>
          </p>
          <p>Correct answer: {card.options[card.correctIndex]}</p>
          <p>{card.explanation}</p>
          <button ref={nextRef} className="primary" onClick={next}>
            {isLast ? "Finish" : "Next card"}
          </button>
        </div>
      )}
      {!answered && <p className="muted">Press 1 to 4, or Tab to an option and press Enter.</p>}
    </section>
  );
}
