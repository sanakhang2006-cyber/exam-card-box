import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { initBoxState } from "./quiz-engine";
import type { QuizCard } from "./types";

const optionsArb = fc.tuple(
  fc.string(),
  fc.string(),
  fc.string(),
  fc.string()
) as fc.Arbitrary<QuizCard["options"]>;

const quizCardsArb: fc.Arbitrary<QuizCard[]> = fc
  .uniqueArray(fc.uuid(), { minLength: 10, maxLength: 10 })
  .chain((ids) =>
    fc.tuple(
      ...ids.map((id) =>
        fc.record({
          id: fc.constant(id),
          question: fc.string(),
          options: optionsArb,
          correctIndex: fc.constantFrom<0 | 1 | 2 | 3>(0, 1, 2, 3),
          explanation: fc.string(),
        })
      )
    )
  ) as fc.Arbitrary<QuizCard[]>;

describe("initBoxState", () => {
  // Feature: exam-card-box, Property 2: New Study_Set starts fully in Box 1
  // **Validates: Requirements 5.1**
  it("places every card of a new Study_Set in box 1, one entry per card", () => {
    fc.assert(
      fc.property(quizCardsArb, (cards) => {
        const state = initBoxState(cards);
        expect(Object.keys(state)).toHaveLength(cards.length);
        for (const card of cards) {
          expect(state[card.id]).toEqual({ box: 1 });
        }
      }),
      { numRuns: 100 }
    );
  });
});
