import { describe, it, expect } from "vitest";
import {
  MAX_SESSIONS,
  addSession,
  deserialize,
  getCardsDueCount,
  getQuizzesCompleted,
  getSessionHistory,
  serialize,
} from "./progress-store";
import { initBoxState } from "./quiz-engine";
import type { QuizCard, QuizSessionRecord, StoredData, StudySetEntry } from "./types";

function cards(n: number): QuizCard[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i + 1}`,
    question: `Q${i + 1}`,
    options: ["a", "b", "c", "d"],
    correctIndex: 0,
    explanation: "e",
  }));
}

function entry(id: string, sessionNumber = 0): StudySetEntry {
  const quizCards = cards(10);
  return {
    studySet: {
      id,
      createdAt: "2025-01-01T00:00:00.000Z",
      notes: { title: id, sections: [] },
      cheatSheet: { title: id, sections: [] },
      quizCards,
    },
    boxState: initBoxState(quizCards),
    sessionNumber,
  };
}

function record(i: number): QuizSessionRecord {
  return {
    id: `s${i}`,
    completedAt: new Date(Date.UTC(2025, 0, 1, 0, i)).toISOString(),
    studySetId: "set",
    studySetTitle: "Set",
    answered: 10,
    correct: i % 11,
  };
}

describe("quiz session history", () => {
  it("loads old saved data that has no sessions field, without marking it corrupt", () => {
    const old = JSON.stringify({ version: 1, studySets: [entry("a")] });
    const result = deserialize(old);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.sessions).toBeUndefined();
      expect(getQuizzesCompleted(result.data)).toBe(0);
      expect(getSessionHistory(result.data)).toEqual([]);
    }
  });

  it("still rejects data with the wrong version", () => {
    expect(deserialize(JSON.stringify({ version: 2, studySets: [] })).ok).toBe(false);
  });

  it("ignores malformed history instead of treating the data as corrupt", () => {
    const result = deserialize(JSON.stringify({ version: 1, studySets: [], sessions: "x" }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.sessions).toEqual([]);
  });

  it("round-trips sessions and returns them newest first", () => {
    let data: StoredData = { version: 1, studySets: [] };
    data = addSession(data, record(1));
    data = addSession(data, record(3));
    data = addSession(data, record(2));
    const result = deserialize(serialize(data));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(getQuizzesCompleted(result.data)).toBe(3);
    expect(getSessionHistory(result.data).map((s) => s.id)).toEqual(["s3", "s2", "s1"]);
  });

  it("keeps only the last 50 sessions", () => {
    let data: StoredData = { version: 1, studySets: [] };
    for (let i = 0; i < MAX_SESSIONS + 5; i++) data = addSession(data, record(i));
    expect(getQuizzesCompleted(data)).toBe(MAX_SESSIONS);
    expect(data.sessions?.[0].id).toBe("s5");
  });

  it("counts cards due in the next session across all study sets", () => {
    const fresh = entry("a"); // all cards in box 1: due every session
    const mixed = entry("b", 0);
    mixed.boxState = { ...mixed.boxState, q1: { box: 2 }, q2: { box: 3 } }; // not due in session 1
    const data: StoredData = { version: 1, studySets: [fresh, mixed] };
    expect(getCardsDueCount(data)).toBe(10 + 8);
  });
});
