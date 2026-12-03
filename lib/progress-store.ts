import type { StoredData } from "./types";

export const STORAGE_KEY = "exam-card-box:v1";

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
    return { ok: true, data: parsed as StoredData };
  } catch {
    return { ok: false };
  }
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
