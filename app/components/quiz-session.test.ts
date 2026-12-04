import { describe, it, expect } from "vitest";
import { answerCurrent, reviewableCount, type Session } from "./quiz-session";
import type { QuizCard, StudySetEntry } from "../../lib/types";

function card(id: string): QuizCard {
  return { id, question: `Question ${id}`, options: ["a", "b", "c", "d"], correctIndex: 2, explanation: `Because ${id}` };
}

function setup(box: 1 | 2 | 3 | 4 | 5 = 3): { entry: StudySetEntry; session: Session } {
  const cards = [card("q1"), card("q2")];
  const entry: StudySetEntry = {
    studySet: {
      id: "set",
      createdAt: "2025-01-01T00:00:00.000Z",
      notes: { title: "Set", sections: [] },
      cheatSheet: { title: "Set", sections: [] },
      quizCards: cards,
    },
    boxState: { q1: { box }, q2: { box } },
    sessionNumber: 1,
  };
  const session: Session = {
    id: 1, cards, index: 0, answeredCurrent: false, selected: null,
    correct: 0, incorrect: 0, finished: false, timed: true, history: [],
  };
  return { entry, session };
}

describe("quiz session answers", () => {
  it("records a timeout as an incorrect answer with no selected option", () => {
    const { entry, session } = setup(3);
    const result = answerCurrent(session, entry, null);
    expect(result).not.toBeNull();
    if (!result) return;
    // Same Leitner rule as a wrong click: the card goes back to box 1.
    expect(result.entry.boxState.q1).toEqual({ box: 1 });
    expect(result.entry.boxState.q2).toEqual({ box: 3 });
    expect(result.session.incorrect).toBe(1);
    expect(result.session.correct).toBe(0);
    expect(result.session.selected).toBeNull();
    expect(result.session.history).toEqual([
      expect.objectContaining({ cardId: "q1", number: 1, chosen: null, correctIndex: 2, explanation: "Because q1" }),
    ]);
  });

  it("gives a timeout and a wrong click the same box result", () => {
    const { entry, session } = setup(4);
    const timeout = answerCurrent(session, entry, null);
    const wrong = answerCurrent(session, entry, 0);
    expect(timeout?.entry.boxState).toEqual(wrong?.entry.boxState);
  });

  it("never records the same question twice", () => {
    const { entry, session } = setup(3);
    const first = answerCurrent(session, entry, 2);
    expect(first).not.toBeNull();
    if (!first) return;
    expect(first.entry.boxState.q1).toEqual({ box: 4 });
    expect(answerCurrent(first.session, first.entry, null)).toBeNull();
    expect(answerCurrent(first.session, first.entry, 1)).toBeNull();
  });

  it("reviews only answered questions that are not on screen", () => {
    const { entry, session } = setup();
    expect(reviewableCount(session)).toBe(0);
    const a = answerCurrent(session, entry, 2)!;
    expect(reviewableCount(a.session)).toBe(0); // its answer is on screen as feedback
    const nextQuestion: Session = { ...a.session, index: 1, answeredCurrent: false, selected: null };
    expect(reviewableCount(nextQuestion)).toBe(1);
  });
});
