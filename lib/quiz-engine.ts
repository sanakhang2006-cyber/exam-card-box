import type { BoxState, QuizCard } from "./types";

type Box = 1 | 2 | 3 | 4 | 5;

export function initBoxState(quizCards: QuizCard[]): BoxState {
  const state: BoxState = {};
  for (const card of quizCards) {
    state[card.id] = { box: 1 };
  }
  return state;
}

export function isDue(box: Box, sessionNumber: number): boolean {
  return sessionNumber % 2 ** (box - 1) === 0;
}

export function selectDueCards(
  boxState: BoxState,
  sessionNumber: number,
  quizCards: QuizCard[]
): QuizCard[] {
  return quizCards.filter((card) => {
    const entry = boxState[card.id];
    return entry !== undefined && isDue(entry.box, sessionNumber);
  });
}

export function recordAnswer(
  boxState: BoxState,
  cardId: string,
  correct: boolean
): BoxState {
  const entry = boxState[cardId];
  if (!entry) return { ...boxState };
  const box: Box = correct ? (Math.min(entry.box + 1, 5) as Box) : 1;
  return { ...boxState, [cardId]: { box } };
}

export function summarize(boxState: BoxState): {
  byBox: Record<Box, number>;
} {
  const byBox: Record<Box, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const id of Object.keys(boxState)) {
    byBox[boxState[id].box] += 1;
  }
  return { byBox };
}
