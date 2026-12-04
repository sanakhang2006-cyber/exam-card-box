import { selectDueCards } from "./quiz-engine";
import type { QuizSessionRecord, StoredData, StudySetEntry } from "./types";

export const STORAGE_KEY = "exam-card-box:v1";

/** Only the most recent sessions are kept. */
export const MAX_SESSIONS = 50;

export type DeserializeResult = { ok: true; data: StoredData } | { ok: false };

export interface LoadResult {
  data: StoredData;
  /** True when saved data existed but could not be read (Req 6.4). */
  corrupt: boolean;
}

function emptyData(): StoredData {
  return { version: 1, studySets: [] };
}

export function serialize(data: StoredData): string {
  return JSON.stringify(data);
}

export function deserialize(json: string): DeserializeResult {
  try {
    const parsed: unknown = JSON.parse(json);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      (parsed as { version?: unknown }).version !== 1 ||
      !Array.isArray((parsed as { studySets?: unknown }).studySets)
    ) {
      return { ok: false };
    }
    const stored = parsed as StoredData;
    const data: StoredData = { ...stored, studySets: stored.studySets.map(normalizeEntry) };
    // Quiz history is optional: missing or malformed history never makes the data corrupt.
    const sessions = (parsed as { sessions?: unknown }).sessions;
    if (sessions === undefined) return { ok: true, data };
    return {
      ok: true,
      data: {
        ...data,
        sessions: Array.isArray(sessions) ? sessions.filter(isSessionRecord) : [],
      },
    };
  } catch {
    return { ok: false };
  }
}

function isIndexList(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((n) => Number.isInteger(n) && n >= 0);
}

/** reviewedSections is optional: a missing field is fine and a malformed one is dropped, never "corrupt". */
function normalizeEntry(entry: StudySetEntry): StudySetEntry {
  if (typeof entry !== "object" || entry === null) return entry;
  const raw = (entry as { reviewedSections?: unknown }).reviewedSections;
  if (raw === undefined || isIndexList(raw)) return entry;
  const copy = { ...entry };
  delete copy.reviewedSections;
  return copy;
}

function isSessionRecord(value: unknown): value is QuizSessionRecord {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.completedAt === "string" &&
    typeof r.studySetId === "string" &&
    typeof r.studySetTitle === "string" &&
    typeof r.answered === "number" &&
    typeof r.correct === "number"
  );
}

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Writes to localStorage. Call after every answer (Req 5.10). No-op on the server. */
export function save(data: StoredData): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, serialize(data));
  } catch (err) {
    console.warn("Progress could not be saved", err);
  }
}

/** Never throws. Missing data yields empty, non-corrupt data; unreadable data yields empty, corrupt data. */
export function load(): LoadResult {
  const storage = getStorage();
  if (!storage) return { data: emptyData(), corrupt: false };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: emptyData(), corrupt: true };
  }
  if (raw === null) return { data: emptyData(), corrupt: false };
  const result = deserialize(raw);
  if (!result.ok) {
    console.warn("Saved data could not be read; starting fresh");
    return { data: emptyData(), corrupt: true };
  }
  return { data: result.data, corrupt: false };
}

export function removeStudySet(data: StoredData, studySetId: string): StoredData {
  return {
    ...data,
    studySets: data.studySets.filter((e) => e.studySet.id !== studySetId),
  };
}

/** Returns a new entry with one cheat sheet section marked (or unmarked) as reviewed. */
export function setSectionReviewed(entry: StudySetEntry, sectionIndex: number, reviewed: boolean): StudySetEntry {
  const set = new Set(entry.reviewedSections ?? []);
  if (reviewed) set.add(sectionIndex);
  else set.delete(sectionIndex);
  return { ...entry, reviewedSections: [...set].sort((a, b) => a - b) };
}

/** Returns new data with the record appended, keeping only the last MAX_SESSIONS. */
export function addSession(data: StoredData, record: QuizSessionRecord): StoredData {
  const sessions = [...(data.sessions ?? []), record].slice(-MAX_SESSIONS);
  return { ...data, sessions };
}

/** Number of saved quiz sessions. Reads saved data when none is passed. */
export function getQuizzesCompleted(data: StoredData = load().data): number {
  return data.sessions?.length ?? 0;
}

/** Saved quiz sessions, newest first. Reads saved data when none is passed. */
export function getSessionHistory(data: StoredData = load().data): QuizSessionRecord[] {
  return [...(data.sessions ?? [])].sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt)
  );
}

/**
 * Cards due now across all study sets. Leitner scheduling here is per session,
 * not per calendar day, so "due" means due in each set's next session
 * (the same cards the Quiz view would offer). Reads saved data when none is passed.
 */
export function getCardsDueCount(data: StoredData = load().data): number {
  return data.studySets.reduce(
    (total, e) =>
      total + selectDueCards(e.boxState, e.sessionNumber + 1, e.studySet.quizCards).length,
    0
  );
}
