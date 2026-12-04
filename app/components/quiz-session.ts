import { recordAnswer } from "../../lib/quiz-engine";
import type { QuizCard, StudySetEntry } from "../../lib/types";

/** Time allowed per question in timed mode. */
export const TIME_LIMIT_MS = 30_000;

/** One question already answered in this session, kept for read-only review. */
export interface AnsweredQuestion {
  cardId: string;
  /** Position in the session, 1-based. */
  number: number;
  question: string;
  options: QuizCard["options"];
  /** The option the student chose, or null when the time ran out with no answer. */
  chosen: number | null;
  correctIndex: QuizCard["correctIndex"];
  explanation: string;
}

export interface Session {
  id: number;
  cards: QuizCard[];
  index: number;
  /** True once the current question has been answered (by a click or a timeout). */
  answeredCurrent: boolean;
  /** Chosen option for the current question; null if none was chosen. */
  selected: number | null;
  correct: number;
  incorrect: number;
  finished: boolean;
  timed: boolean;
  history: AnsweredQuestion[];
}

/**
 * Records an answer to the current question. `optionIndex` null means the time ran out:
 * it is recorded as incorrect through the same Leitner rule (recordAnswer) as a wrong click.
 * Returns null if the current question was already answered, so nothing is ever recorded twice.
 */
export function answerCurrent(
  session: Session,
  entry: StudySetEntry,
  optionIndex: number | null
): { session: Session; entry: StudySetEntry } | null {
  if (session.finished || session.answeredCurrent) return null;
  const card = session.cards[session.index];
  if (!card) return null;
  const isCorrect = optionIndex !== null && optionIndex === card.correctIndex;
  return {
    entry: { ...entry, boxState: recordAnswer(entry.boxState, card.id, isCorrect) },
    session: {
      ...session,
      answeredCurrent: true,
      selected: optionIndex,
      correct: session.correct + (isCorrect ? 1 : 0),
      incorrect: session.incorrect + (isCorrect ? 0 : 1),
      history: [
        ...session.history,
        {
          cardId: card.id,
          number: session.index + 1,
          question: card.question,
          options: card.options,
          chosen: optionIndex,
          correctIndex: card.correctIndex,
          explanation: card.explanation,
        },
      ],
    },
  };
}

/** How many answered questions can be reviewed: all of them except the one already on screen. */
export function reviewableCount(session: Session): number {
  return session.answeredCurrent ? session.history.length - 1 : session.history.length;
}
