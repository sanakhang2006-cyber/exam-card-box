"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CheatSheetView from "../components/CheatSheetView";
import QuizView from "../components/QuizView";
import HistoryView from "../components/HistoryView";
import ResurrectionChamber, {
  fileProblem,
  isTextFile,
  type ChamberResult,
  type Phase,
  type StudyView,
} from "./ResurrectionChamber";
import MemoryVault from "./MemoryVault";
import { initBoxState } from "@/lib/quiz-engine";
import { addSession, getSessionHistory, load, removeStudySet, save } from "@/lib/progress-store";
import type { QuizSessionRecord, StoredData, StudySet, StudySetEntry } from "@/lib/types";

type View = "input" | "cards" | "notes" | "quiz" | "cheat" | "history";

const EMPTY: StoredData = { version: 1, studySets: [] };

interface GenerateResponse {
  studySet?: StudySet;
  truncated?: boolean;
  error?: { message?: string };
}

/**
 * POST to /api/generate (same endpoint and body as before). XMLHttpRequest is used instead of fetch
 * because its upload "load" event tells us, truthfully, when the request body has been sent.
 */
function postGenerate(
  body: XMLHttpRequestBodyInit,
  json: boolean,
  onSent: () => void
): Promise<{ status: number; payload: GenerateResponse | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/generate");
    if (json) xhr.setRequestHeader("Content-Type", "application/json");
    xhr.upload.addEventListener("load", onSent);
    xhr.addEventListener("load", () => {
      let payload: GenerateResponse | null = null;
      try {
        payload = JSON.parse(xhr.responseText) as GenerateResponse;
      } catch {
        payload = null;
      }
      resolve({ status: xhr.status, payload });
    });
    xhr.addEventListener("error", () => reject(new Error("network")));
    xhr.addEventListener("abort", () => reject(new Error("aborted")));
    xhr.send(body);
  });
}

/** A study set is only shown as resurrected if the parts the result screen uses are really there. */
function isUsableStudySet(s: StudySet | undefined): s is StudySet {
  return (
    !!s &&
    typeof s.id === "string" &&
    Array.isArray(s.quizCards) &&
    Array.isArray(s.notes?.sections) &&
    Array.isArray(s.cheatSheet?.sections)
  );
}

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
  const [phase, setPhase] = useState<Phase>("idle");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<ChamberResult | null>(null);
  const busyRef = useRef(false);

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
    if (wanted === "input" || wanted === "history" || wanted === "cards" || wanted === "notes") {
      setView(wanted); // the Memory Vault shows its own empty state when there is no study set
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

  const canSubmit = !loading && (file ? fileProblem(file) === null : text.trim().length > 0);

  async function handleSubmit() {
    // The ref blocks a second click before React has re-rendered the disabled button.
    if (busyRef.current || !canSubmit) return;
    busyRef.current = true;
    setError(null);
    setResult(null);
    setLoading(true);
    const started = Date.now();
    setStartedAt(started);
    setPhase("reading");
    try {
      let body: XMLHttpRequestBodyInit;
      let json = true;
      if (file && isTextFile(file)) {
        let fileText: string;
        try {
          fileText = await file.text();
        } catch {
          setError(`${file.name}: could not read this file`);
          setPhase("error");
          return;
        }
        body = JSON.stringify({ text: fileText });
      } else if (file) {
        const form = new FormData();
        form.append("file", file);
        body = form;
        json = false;
      } else {
        body = JSON.stringify({ text });
      }

      const { status, payload } = await postGenerate(body, json, () => setPhase("writing"));

      if (status < 200 || status >= 300 || !isUsableStudySet(payload?.studySet)) {
        setError(payload?.error?.message ?? "Something went wrong. Please try again.");
        setPhase("error");
        return; // keep the input for resubmission (Req 2.6)
      }

      const studySet = payload.studySet;
      const entry = {
        studySet,
        boxState: initBoxState(studySet.quizCards),
        sessionNumber: 0,
      };
      persist({ ...dataRef.current, studySets: [entry, ...dataRef.current.studySets] });
      setActiveId(studySet.id);
      setTruncated(payload.truncated === true);
      setText("");
      setFile(null);
      setFileKey((k) => k + 1);
      // Success is shown only now: the response was valid and the set has been saved.
      setResult({
        studySet,
        truncated: payload.truncated === true,
        seconds: Math.round((Date.now() - started) / 1000),
      });
      setPhase("done");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPhase("error");
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function handleFile(next: File | null) {
    setFile(next);
    if (!next) setFileKey((k) => k + 1);
    setError(null);
    if (phase === "error") setPhase("idle");
  }

  function leaveChamber(next: StudyView) {
    if (phase === "done") {
      setPhase("idle");
      setResult(null);
    }
    setView(next);
  }

  function newStudySet() {
    setPhase("idle");
    setResult(null);
    setTruncated(false);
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

  if (view === "input") {
    return (
      <ResurrectionChamber
        corrupt={corrupt}
        file={file}
        fileKey={fileKey}
        onFile={handleFile}
        text={text}
        onText={setText}
        canSubmit={canSubmit}
        loading={loading}
        phase={phase}
        startedAt={startedAt}
        error={error}
        onSubmit={handleSubmit}
        result={result}
        onNewSet={newStudySet}
        hasActive={!!active}
        onNavigate={leaveChamber}
        saved={data.studySets}
        onOpenSet={openSet}
        onDelete={handleDelete}
      />
    );
  }

  if (view === "cards" || view === "notes") {
    return (
      <MemoryVault
        entry={active}
        sets={data.studySets}
        tab={view}
        onTab={setView}
        onSelectSet={setActiveId}
        onNavigate={setView}
      />
    );
  }

  if (view === "history") {
    return (
      <HistoryView
        sessions={getSessionHistory(data)}
        corrupt={corrupt}
        hasActive={!!active}
        onNavigate={setView}
      />
    );
  }

  if (view === "cheat" && active) {
    return <CheatSheetView entry={active} onChange={handleEntryChange} onNavigate={setView} />;
  }

  if (view === "quiz" && active) {
    return (
      <QuizView
        entry={active}
        onChange={handleEntryChange}
        onSessionComplete={handleSessionComplete}
        onNavigate={setView}
      />
    );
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
            onClick={() => setView("history")}
          >
            History
          </button>
          <button
            type="button"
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


        {active && (
          <section aria-labelledby="study-heading">
            {truncated && (
              <div className="banner notice" role="status">
                Your text was longer than 30000 characters and was truncated to 30000 characters.
              </div>
            )}
            <h2 id="study-heading">{active.studySet.notes.title || "Study set"}</h2>
            <button type="button" className="danger" onClick={() => handleDelete(active.studySet)}>
              Delete this study set
            </button>
          </section>
        )}
      </main>
    </>
  );
}
