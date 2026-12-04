"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import NotesView from "../components/NotesView";
import CheatSheetView from "../components/CheatSheetView";
import QuizView from "../components/QuizView";
import HistoryView from "../components/HistoryView";
import { initBoxState } from "@/lib/quiz-engine";
import { addSession, getSessionHistory, load, removeStudySet, save } from "@/lib/progress-store";
import type { QuizSessionRecord, StoredData, StudySet, StudySetEntry } from "@/lib/types";

type View = "input" | "notes" | "quiz" | "cheat" | "history";

const EMPTY: StoredData = { version: 1, studySets: [] };

const NAV: { view: Exclude<View, "input" | "history">; label: string }[] = [
  { view: "notes", label: "Notes" },
  { view: "quiz", label: "Quiz" },
  { view: "cheat", label: "Cheat Sheet" },
];

export default function Home() {
  const [data, setData] = useState<StoredData>(EMPTY);
  const [corrupt, setCorrupt] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<View>("input");
  const [truncated, setTruncated] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load saved data after mount (localStorage is not available during SSR).
  useEffect(() => {
    const result = load();
    setData(result.data);
    setCorrupt(result.corrupt);
    // Optional deep link from the dashboard: /archive?view=quiz&set=<id>
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("view");
    const chosen =
      result.data.studySets.find((e) => e.studySet.id === params.get("set")) ??
      result.data.studySets[0];
    if (chosen) setActiveId(chosen.studySet.id);
    if (wanted === "input" || wanted === "history") {
      setView(wanted);
    } else if (chosen) {
      setView(wanted === "quiz" || wanted === "cheat" ? wanted : "notes");
    }
  }, []);

  // Always holds the latest data so rapid quiz updates never use a stale copy.
  const dataRef = useRef(data);
  dataRef.current = data;

  const active = data.studySets.find((e) => e.studySet.id === activeId) ?? null;

  function persist(next: StoredData) {
    dataRef.current = next;
    setData(next);
    save(next);
  }

  // Quiz progress: replace the matching entry and save synchronously (Req 5.10).
  const handleEntryChange = useCallback((entry: StudySetEntry) => {
    const current = dataRef.current;
    const next: StoredData = {
      ...current,
      studySets: current.studySets.map((e) =>
        e.studySet.id === entry.studySet.id ? entry : e
      ),
    };
    dataRef.current = next;
    setData(next);
    save(next);
  }, []);

  // Quiz history: append one record when a session reaches its summary screen.
  const handleSessionComplete = useCallback((record: QuizSessionRecord) => {
    const next = addSession(dataRef.current, record);
    dataRef.current = next;
    setData(next);
    save(next);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      let response: Response;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        response = await fetch("/api/generate", { method: "POST", body: form });
      } else {
        response = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
      }

      let body: {
        studySet?: StudySet;
        truncated?: boolean;
        error?: { message?: string };
      } | null = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (!response.ok || !body?.studySet) {
        setError(body?.error?.message ?? "Something went wrong. Please try again.");
        return; // keep the input text for resubmission (Req 2.6)
      }

      const studySet = body.studySet;
      const entry = {
        studySet,
        boxState: initBoxState(studySet.quizCards),
        sessionNumber: 0,
      };
      persist({ ...data, studySets: [entry, ...data.studySets] });
      setActiveId(studySet.id);
      setTruncated(body.truncated === true);
      setView("notes");
      setText("");
      setFile(null);
      setFileKey((k) => k + 1);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleDelete(studySet: StudySet) {
    const label = studySet.notes.title || "this study set";
    if (!window.confirm(`Delete "${label}" and its quiz progress?`)) return;
    const next = removeStudySet(data, studySet.id);
    persist(next);
    if (studySet.id === activeId) {
      setActiveId(null);
      setTruncated(false);
      setView("input");
    }
  }

  function openSet(id: string) {
    setActiveId(id);
    setTruncated(false);
    setView("notes");
  }

  return (
    <>
      <header className="app-header">
        <h1>Exam Card Box</h1>
        <nav className="nav" aria-label="Main">
          {NAV.map(({ view: v, label }) => (
            <button
              key={v}
              type="button"
              disabled={!active}
              aria-current={view === v ? "page" : undefined}
              onClick={() => setView(v)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-current={view === "history" ? "page" : undefined}
            onClick={() => setView("history")}
          >
            History
          </button>
          <button
            type="button"
            aria-current={view === "input" ? "page" : undefined}
            onClick={() => setView("input")}
          >
            New study set
          </button>
        </nav>
      </header>

      <main className="container">
        {corrupt && (
          <div className="banner notice" role="status">
            Saved data could not be read; starting fresh.
          </div>
        )}

        {view === "input" && (
          <section aria-labelledby="input-heading">
            <h2 id="input-heading">Create a study set</h2>
            <form onSubmit={handleSubmit}>
              <label className="field">
                <span>Upload a PDF or .pptx file (max 10 MB)</span>
                <input
                  key={fileKey}
                  type="file"
                  accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  disabled={loading}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <label className="field">
                <span>Or paste your text</span>
                <textarea
                  value={text}
                  disabled={loading}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>

              {error && (
                <div className="banner error" role="alert">
                  {error}
                </div>
              )}

              <button type="submit" className="primary" disabled={loading || (!file && !text.trim())}>
                Generate
              </button>

              {loading && (
                <div className="progress" role="status">
                  <span className="spinner" aria-hidden="true" />
                  Generating your study set…
                </div>
              )}
            </form>

            {data.studySets.length > 0 && (
              <section aria-labelledby="saved-heading" style={{ marginTop: "2rem" }}>
                <h2 id="saved-heading">Saved study sets</h2>
                <ul className="saved-list">
                  {data.studySets.map(({ studySet }) => (
                    <li key={studySet.id}>
                      <span className="title">
                        {studySet.notes.title || "Untitled"}{" "}
                        <span className="muted">
                          ({new Date(studySet.createdAt).toLocaleDateString()})
                        </span>
                      </span>
                      <span className="actions">
                        <button type="button" onClick={() => openSet(studySet.id)}>
                          Open
                        </button>
                        <button type="button" className="danger" onClick={() => handleDelete(studySet)}>
                          Delete
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </section>
        )}

        {view === "history" && <HistoryView sessions={getSessionHistory(data)} />}

        {view !== "input" && view !== "history" && active && (
          <section aria-labelledby="study-heading">
            {truncated && (
              <div className="banner notice" role="status">
                Your text was longer than 30000 characters and was truncated to 30000 characters.
              </div>
            )}
            <h2 id="study-heading">{active.studySet.notes.title || "Study set"}</h2>
            {view === "notes" && <NotesView notes={active.studySet.notes} />}
            {view === "quiz" && <QuizView
                entry={active}
                onChange={handleEntryChange}
                onSessionComplete={handleSessionComplete}
              />}
            {view === "cheat" && <CheatSheetView cheatSheet={active.studySet.cheatSheet} />}
            <button type="button" className="danger" onClick={() => handleDelete(active.studySet)}>
              Delete this study set
            </button>
          </section>
        )}
      </main>
    </>
  );
}
