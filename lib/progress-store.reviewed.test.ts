import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, deserialize, load, removeStudySet, save, setSectionReviewed } from "./progress-store";
import { initBoxState } from "./quiz-engine";
import type { QuizCard, StoredData, StudySetEntry } from "./types";

function entry(id: string): StudySetEntry {
  const quizCards: QuizCard[] = [
    { id: "q1", question: "Q", options: ["a", "b", "c", "d"], correctIndex: 0, explanation: "e" },
  ];
  return {
    studySet: {
      id,
      createdAt: "2025-01-01T00:00:00.000Z",
      notes: { title: id, sections: [] },
      cheatSheet: {
        title: id,
        sections: [
          { heading: "A", bullets: ["one"] },
          { heading: "B", bullets: ["two"] },
          { heading: "C", bullets: ["three"] },
        ],
      },
      quizCards,
    },
    boxState: initBoxState(quizCards),
    sessionNumber: 0,
  };
}

// A minimal in-memory localStorage, so the real save() and load() run in Node.
let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});
afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe("cheat sheet reviewed checklist", () => {
  it("loads old saved data without reviewedSections, with no corrupt flag", () => {
    store.set(STORAGE_KEY, JSON.stringify({ version: 1, studySets: [entry("old")] }));
    const result = load();
    expect(result.corrupt).toBe(false);
    expect(result.data.studySets).toHaveLength(1);
    expect(result.data.studySets[0].reviewedSections).toBeUndefined();
  });

  it("saves the checklist and loads it back (survives a refresh)", () => {
    let e = entry("set");
    e = setSectionReviewed(e, 2, true);
    e = setSectionReviewed(e, 0, true);
    e = setSectionReviewed(e, 0, true); // no duplicates
    save({ version: 1, studySets: [e] });
    const reloaded = load();
    expect(reloaded.corrupt).toBe(false);
    expect(reloaded.data.studySets[0].reviewedSections).toEqual([0, 2]);
    const unchecked = setSectionReviewed(reloaded.data.studySets[0], 2, false);
    expect(unchecked.reviewedSections).toEqual([0]);
  });

  it("drops a malformed checklist instead of marking the data corrupt", () => {
    const bad = { ...entry("bad"), reviewedSections: "yes" };
    store.set(STORAGE_KEY, JSON.stringify({ version: 1, studySets: [bad] }));
    const result = load();
    expect(result.corrupt).toBe(false);
    expect(result.data.studySets[0].reviewedSections).toBeUndefined();
  });

  it("keeps the version check working", () => {
    expect(deserialize(JSON.stringify({ version: 2, studySets: [] })).ok).toBe(false);
  });

  it("removes the checklist together with its study set", () => {
    const data: StoredData = {
      version: 1,
      studySets: [setSectionReviewed(entry("a"), 1, true), setSectionReviewed(entry("b"), 0, true)],
    };
    const next = removeStudySet(data, "a");
    expect(next.studySets.map((s) => s.studySet.id)).toEqual(["b"]);
    expect(next.studySets[0].reviewedSections).toEqual([0]);
  });
});
