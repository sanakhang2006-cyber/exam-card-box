# Design Document

## Overview

Exam Card Box is a single-page web app with a thin backend proxy. The Student uploads a PDF/PPTX file or pastes text; the backend extracts plain text, sends it to an AI model, and returns a validated Study_Set (Notes_Page, 10 Quiz_Cards, Cheat_Sheet). The frontend stores Study_Sets and Leitner box positions in browser `localStorage` and runs the Leitner-box quiz scheduling entirely client-side (no server state, no accounts).

The one-day build is split along this boundary on purpose: the backend's only job is "text in, validated JSON out," which keeps it stateless and easy to test. All stateful logic (progress, box scheduling, persistence) lives in the browser as pure functions, which is also what makes those functions suitable for property-based testing.

## Architecture

```mermaid
graph TD
    subgraph Browser
        UI[UI Views: Input / Notes / Quiz / Cheat Sheet]
        QE[Quiz_Engine - pure logic]
        PS[Progress_Store - localStorage]
        UI --> QE
        QE --> PS
        PS --> UI
    end
    subgraph Server
        API[API Route: /api/generate]
        GEN[Generator]
        API --> GEN
    end
    UI -- "file or pasted text" --> API
    GEN -- "extracted text prompt" --> AI[AI_Service]
    AI -- "JSON response" --> GEN
    GEN -- "validated Study_Set JSON" --> UI
```

**Stack choice:** a single Next.js app (React + an API route) running on one Node.js process. This avoids standing up a separate backend project, keeps the "server-side API key" requirement (Req 2.8) trivial to satisfy (API route runs server-side only), and is fast to scaffold for a one-day build. Plain static HTML/JS was considered but rejected because it has no server-side place to hide the AI API key.

**Input_Handler placement:** file parsing (PDF/PPTX text extraction) happens in the API route, not the browser, because:
- It keeps the client bundle small (no PDF/PPTX parsing libraries shipped to the browser).
- The 10 MB file and the extracted text both need to cross the network anyway to reach the AI_Service, so extracting server-side avoids sending the same data twice.

## Components and Interfaces

### Input_Handler (server, `lib/input-handler.ts`)

Extracts plain text from an uploaded file or passes through pasted text, then applies the validation/truncation rules from Requirement 1.

```ts
type InputResult =
  | { ok: true; text: string; truncated: boolean }
  | { ok: false; reason: "unsupported-type" | "too-large" | "too-short" | "extraction-failed"; message: string };

function extractFromPdf(buffer: Buffer): Promise<string>;      // uses pdf-parse
function extractFromPptx(buffer: Buffer): Promise<string>;     // uses JSZip + XML text-node scan
function processInput(input: { kind: "file"; filename: string; mimeType: string; buffer: Buffer } | { kind: "text"; text: string }): Promise<InputResult>;
```

- PDF extraction uses `pdf-parse` (a thin wrapper around `pdf.js` for plain-text extraction) — chosen because the app only needs plain text, not layout/coordinates. [pdf-parse via strapi.io overview](https://strapi.io/blog/7-best-javascript-pdf-parsing-libraries-nodejs-2025)
- PPTX extraction unzips the `.pptx` (a zip archive) with `jszip` and reads text out of each `ppt/slides/slideN.xml` by collecting `<a:t>` node contents, concatenated per slide. This avoids a full OOXML parser dependency, which is more than this app needs.
- 10 MB limit and file-type check happen before extraction (Req 1.4, 1.5). Length checks (200 char min, 30000 char truncation) happen after extraction (Req 1.6, 1.8), uniformly for both files and pasted text.

### Generator (server, `lib/generator.ts`)

```ts
interface StudySet {
  id: string;
  createdAt: string; // ISO timestamp
  notes: { title: string; sections: { heading: string; bullets: string[] }[] };
  cheatSheet: { title: string; sections: { heading: string; bullets: string[] }[] };
  quizCards: QuizCard[]; // exactly 10
}

interface QuizCard {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

function buildPrompt(sourceText: string): string;
function validateStudySet(raw: unknown): { ok: true; studySet: Omit<StudySet, "id" | "createdAt"> } | { ok: false; errors: string[] };
async function generateStudySet(sourceText: string): Promise<{ ok: true; studySet: StudySet } | { ok: false; message: string }>;
```

- `generateStudySet` calls the AI_Service once, runs the result through `validateStudySet`, and retries exactly once on failure (Req 2.5) before surfacing an error (Req 2.6).
- `validateStudySet` is a pure function (no network calls) — easy to unit test with hand-built fixtures and to property-test against structurally-varied generated JSON (see Correctness Properties).
- The AI_Service is called with a JSON-mode / structured-output prompt so the response is already close to the `StudySet` shape; `validateStudySet` is the authority on correctness regardless of what the model returns.

### API Route (server, `app/api/generate/route.ts`)

Single endpoint: accepts multipart form data (file) or JSON (`{ text }`), runs `processInput` then `generateStudySet`, and returns either the `StudySet` or a structured error. The AI_Service API key is read from a server-only environment variable and never serialized into any response body (Req 2.8).

### Quiz_Engine (client, `lib/quiz-engine.ts`)

All functions are pure and operate on plain data structures, which is what makes this module the primary target for property-based tests.

```ts
interface BoxState {
  [quizCardId: string]: { box: 1 | 2 | 3 | 4 | 5 };
}

function initBoxState(quizCards: QuizCard[]): BoxState; // Req 5.1: all cards start in box 1
function isDue(box: 1 | 2 | 3 | 4 | 5, sessionNumber: number): boolean; // Req 5.6
function selectDueCards(boxState: BoxState, sessionNumber: number, quizCards: QuizCard[]): QuizCard[]; // Req 5.2, 5.7 (caller shuffles)
function recordAnswer(boxState: BoxState, cardId: string, correct: boolean): BoxState; // Req 5.4, 5.5 — returns new state
function summarize(boxState: BoxState): { byBox: Record<1 | 2 | 3 | 4 | 5, number> }; // Req 5.8, 5.9
```

- `sessionNumber` is a per-Study_Set counter stored alongside `BoxState` in the Progress_Store, incremented each time a Quiz_Session starts. This is what "due every 2nd/4th/8th/16th session" (Req 5.6) is measured against: a card in box *b* is due when `sessionNumber % 2^(b-1) === 0` (box 1 → every session, box 5 → every 16th).
- Shuffling (Req 5.7) is kept out of `selectDueCards` so the due-card *set* itself (a pure, testable property) is decoupled from randomness; the UI layer shuffles the returned array before presenting cards.
- `recordAnswer` returns a new `BoxState` rather than mutating, so the caller can persist it immediately (Req 5.10) before rendering the next card.

### Progress_Store (client, `lib/progress-store.ts`)

```ts
interface StoredData {
  version: 1;
  studySets: { studySet: StudySet; boxState: BoxState; sessionNumber: number }[];
}

function serialize(data: StoredData): string;              // JSON.stringify
function deserialize(json: string): { ok: true; data: StoredData } | { ok: false }; // Req 6.4
function save(data: StoredData): void;                      // writes to localStorage
function load(): StoredData;                                // reads from localStorage, falls back to empty on failure
function removeStudySet(data: StoredData, studySetId: string): StoredData; // Req 6.5
```

- `serialize`/`deserialize` are the pair under the round-trip property in Requirement 6.3.
- `load()` wraps `deserialize` and on failure returns `{ version: 1, studySets: [] }` plus a flag the UI uses to show the "data could not be loaded" message (Req 6.4), rather than throwing.

### UI Views (client, React components)

- **Input view**: file selector + text field + one generate button + progress indicator while `/api/generate` is in flight (Req 2.2, 7.2).
- **Notes view**, **Quiz view**, **Cheat Sheet view**: reachable from one navigation bar (Req 7.1). Quiz view shows the five Leitner boxes with counts (Req 7.3, 5.8/5.9) and the active Quiz_Card with keyboard-selectable options (Req 7.6).
- Print layout for the Cheat Sheet uses a dedicated print CSS (`@media print`) that hides navigation and fits one A4 page (Req 4.3).

## Data Models

```ts
// Persisted shape (Progress_Store), version 1
interface StoredData {
  version: 1;
  studySets: StudySetEntry[];
}

interface StudySetEntry {
  studySet: StudySet;
  boxState: BoxState;      // { [quizCardId]: { box: 1|2|3|4|5 } }
  sessionNumber: number;   // sessions started for this Study_Set, starts at 0
}

interface StudySet {
  id: string;
  createdAt: string;
  notes: NotesPage;
  cheatSheet: CheatSheet;
  quizCards: QuizCard[];   // exactly 10
}

interface NotesPage { title: string; sections: Section[]; }   // ≤ 400 words total
interface CheatSheet { title: string; sections: Section[]; }  // ≤ 300 words total
interface Section { heading: string; bullets: string[]; }

interface QuizCard {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}
```

Only one `StudySet` is "active" at a time in the UI (Req scope limit), but prior `StudySetEntry` records remain in `StoredData.studySets` so the Student can switch back or delete them (Req 6.5). The `version` field exists so a future format change can be detected; for this build, `deserialize` only accepts `version === 1` and treats anything else as invalid data (falls back to empty, Req 6.4).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Serialization round trip

For any valid `StoredData` value, `deserialize(serialize(data))` produces a value deeply equal to `data`.

**Validates: Requirements 6.2, 6.3**

### Property 2: New Study_Set starts fully in Box 1

For any list of 10 Quiz_Cards, `initBoxState(quizCards)` places every card in box 1.

**Validates: Requirements 5.1**

### Property 3: Answering moves a card to the correct box

For any `BoxState`, any card id present in it, and any boolean answer outcome, `recordAnswer` moves that card to box 1 if the answer was incorrect, and to `min(currentBox + 1, 5)` if the answer was correct; all other cards' boxes are unchanged.

**Validates: Requirements 5.4, 5.5**

### Property 4: Due-card selection matches the box schedule

For any `BoxState` and any session number, `selectDueCards` returns exactly the cards whose box `b` satisfies `sessionNumber % 2^(b-1) === 0`, and no others.

**Validates: Requirements 5.2, 5.6**

### Property 5: Box summary totals are conserved

For any `BoxState`, the sum of counts returned by `summarize` across all five boxes equals the number of cards in the `BoxState`, and every card is counted in exactly one box.

**Validates: Requirements 5.8, 5.9**

### Property 6: Deleting a Study_Set removes only that entry

For any `StoredData` with at least one entry and any Study_Set id present in it, `removeStudySet` returns data whose entries are exactly the input entries minus the one matching that id, with all other entries unchanged.

**Validates: Requirements 6.5**

### Property 7: Validator accepts only well-formed Study_Sets

For any generated candidate object, `validateStudySet` returns `ok: true` if and only if the object has exactly 10 quiz cards, each with 4 options, one correct index in range, a non-empty question, and a non-empty explanation, plus a notes section and a cheat sheet section.

**Validates: Requirements 2.3, 2.4**

### Property 8: Truncation is applied exactly at the boundary

For any input text, `processInput` returns text of length at most 30000, and returns the original text unchanged (with `truncated: false`) whenever its length is at most 30000, and a 30000-character prefix with `truncated: true` whenever its length exceeds 30000.

**Validates: Requirements 1.8**

#### Prework note

Prework analysis (via the `prework` tool) classified each acceptance criterion in Requirements 1, 2, 5, and 6 as PROPERTY, EXAMPLE, or not testable before the properties above were drafted, then a reflection pass consolidated overlapping candidates — e.g. separate "box 1 is due every session" / "box 2 is due every 2nd session" ... criteria collapsed into Property 4's single modulus-based statement, and separate "has 4 options" / "has one correct option" / "has explanation" checks collapsed into Property 7. UI-only criteria (file selector layout, contrast ratio, navigation bar presence, print dialog opening) and infrastructure criteria (API key kept server-side) were classified as not amenable to property-based testing and are covered by example/unit/manual checks instead (see Testing Strategy).

## Error Handling

- **Unsupported file type (Req 1.4)**: `processInput` returns `{ ok: false, reason: "unsupported-type" }`; UI shows the list of supported types (PDF, .pptx) without calling the AI_Service.
- **File too large (Req 1.5)**: checked before reading the file body; UI shows the 10 MB limit.
- **Text too short (Req 1.6)**: checked after extraction/paste; UI shows a "more content needed" message and keeps the Student on the input screen.
- **Extraction failure (Req 1.7)**: `extractFromPdf`/`extractFromPptx` errors are caught in `processInput` and mapped to `{ ok: false, reason: "extraction-failed", message: "<filename>: could not read this file" }`; input screen stays active.
- **AI_Service validation failure (Req 2.5, 2.6)**: `generateStudySet` retries once; on a second failure, or on a network/timeout error reaching the AI_Service, it returns `{ ok: false, message }`, the API route responds with a 4xx/5xx and a short message, and the frontend keeps the Student's input text in the field so they can resubmit without retyping.
- **Corrupt Progress_Store data (Req 6.4)**: `load()` catches JSON parse errors and schema mismatches from `deserialize`, logs a warning, shows a one-time banner ("saved data could not be read; starting fresh"), and returns an empty `StoredData`.
- **No cards due (Req 5.9)**: not an error — `selectDueCards` returning an empty array is a valid state; the Quiz view shows box counts and an "study all cards now" option instead of a blank quiz.

## Testing Strategy

**Unit tests** (Vitest or Jest) cover concrete examples and integration points:
- `extractFromPdf` / `extractFromPptx` against 1–2 small fixture files (one normal, one that fails to parse) — Req 1.1, 1.2, 1.7.
- API route behavior for unsupported type, oversized file, short text, and the "truncation notice" message — Req 1.4, 1.5, 1.6, 1.8 (message/notice wording is an example-based check; the truncation boundary itself is Property 8).
- `generateStudySet` retry behavior using a mocked AI_Service client that fails once then succeeds, and fails twice — Req 2.5, 2.6.
- API key is read only from `process.env` server-side and never appears in any client bundle or API response body — a one-time build/grep check (Req 2.8), not a per-request test.
- UI-level checks (navigation bar, five labeled boxes, keyboard-only answering, print dialog opens, no horizontal scroll at 360–1440 px, 4.5:1 contrast) — manual or snapshot/accessibility-linter checks (Req 7.1–7.6); these are UI rendering concerns, not pure-function properties, so PBT does not apply to them.

**Property-based tests** (`fast-check`, a mature JS/TS PBT library) implement each Correctness Property above as a single test, minimum 100 iterations, each tagged with a comment naming the design property:

```ts
// Feature: exam-card-box, Property 1: For any valid StoredData value, deserialize(serialize(data)) produces a value deeply equal to data.
test("serialization round trip", () => {
  fc.assert(
    fc.property(storedDataArbitrary, (data) => {
      const result = deserialize(serialize(data));
      return result.ok && deepEqual(result.data, data);
    }),
    { numRuns: 100 }
  );
});
```

- Custom `fc` arbitraries are built for `StudySet`, `QuizCard`, and `BoxState` so the same generators back Properties 1–7.
- Property 7 (validator) additionally uses arbitraries that generate *malformed* candidates (wrong option count, missing fields, out-of-range `correctIndex`) mixed with well-formed ones, so the test can assert the validator rejects exactly the malformed cases.
- Property 8 (truncation) generates strings of varying length around the 30000-character boundary (including exactly 30000 and 30001) to directly test the edge.

This gives two layers: unit tests pin down specific scenarios and wiring (file parsing, retries, UI structure), and property tests pin down the general correctness of the pure logic (serialization, box scheduling, validation) that the Leitner-box feature depends on.
