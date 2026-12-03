# Implementation Plan: Exam Card Box

## Overview

Build a single Next.js (TypeScript) app. Pure logic (Quiz_Engine, Progress_Store, validator) is built first and property-tested with `fast-check` and Vitest. The server pieces (Input_Handler, Generator, API route) come next, followed by the React views, which are wired together last. Scope is kept to what one developer can finish in a day.

## Tasks

- [x] 1. Scaffold project and shared types
  - Create a Next.js + TypeScript app in the workspace root (App Router)
  - Install `pdf-parse`, `jszip`, `vitest`, `fast-check`
  - Add `lib/types.ts` with `StudySet`, `QuizCard`, `Section`, `BoxState`, `StudySetEntry`, `StoredData`
  - Add a `.env.example` with a server-only AI API key variable, and add `.env.local` to `.gitignore`
  - Add a `test` script that runs `vitest --run`
  - _Requirements: 2.8_

- [x] 2. Implement Quiz_Engine (`lib/quiz-engine.ts`)
  - [x] 2.1 Implement `initBoxState`, `isDue`, `selectDueCards`, `recordAnswer`, `summarize`
    - All functions pure; `recordAnswer` returns a new state
    - A card in box b is due when `sessionNumber % 2^(b-1) === 0`
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.6, 5.8, 5.9_

  - [x] 2.2 Write property test for initial box state
    - **Property 2: New Study_Set starts fully in Box 1**
    - **Validates: Requirements 5.1**

  - [ ]* 2.3 Write property test for answer handling
    - **Property 3: Answering moves a card to the correct box**
    - **Validates: Requirements 5.4, 5.5**

  - [ ]* 2.4 Write property test for due-card selection
    - **Property 4: Due-card selection matches the box schedule**
    - **Validates: Requirements 5.2, 5.6**

  - [ ]* 2.5 Write property test for summary totals
    - **Property 5: Box summary totals are conserved**
    - **Validates: Requirements 5.8, 5.9**

- [x] 3. Implement Progress_Store (`lib/progress-store.ts`)
  - [x] 3.1 Implement `serialize`, `deserialize`, `save`, `load`, `removeStudySet`
    - `deserialize` accepts only `version === 1`
    - `load` returns empty data and a "corrupt" flag on failure instead of throwing
    - `save` is called after every answer so box positions persist before the next card
    - _Requirements: 5.10, 6.1, 6.2, 6.4, 6.5_

  - [ ]* 3.2 Write property test for serialization round trip
    - **Property 1: Serialization round trip**
    - **Validates: Requirements 6.2, 6.3**

  - [ ]* 3.3 Write property test for deletion
    - **Property 6: Deleting a Study_Set removes only that entry**
    - **Validates: Requirements 6.5**

- [x] 4. Implement Input_Handler (`lib/input-handler.ts`)
  - [x] 4.1 Implement `extractFromPdf`, `extractFromPptx`, `processInput`
    - Check file type and the 10 MB limit before extraction
    - PPTX: read `<a:t>` text from each `ppt/slides/slideN.xml` via JSZip
    - After extraction, enforce the 200-character minimum and truncate to 30000 characters with a `truncated` flag
    - Map extraction errors to a message that names the file
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [ ]* 4.2 Write property test for truncation boundary
    - **Property 8: Truncation is applied exactly at the boundary**
    - **Validates: Requirements 1.8**

  - [ ]* 4.3 Write unit tests for input validation and extraction
    - Unsupported type, oversized file, short text, a small PDF and PPTX fixture, and a corrupt file
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7_

- [x] 5. Implement Generator (`lib/generator.ts`)
  - [x] 5.1 Implement `buildPrompt`, `validateStudySet`, `generateStudySet`
    - Call the AI_Service with a JSON-output prompt that asks for notes of at most 400 words, a cheat sheet of at most 300 words, and exactly 10 quiz cards
    - Validate the structure, retry once on failure, then return an error message
    - Read the API key from `process.env` on the server only
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.8, 3.1, 4.1_

  - [ ]* 5.2 Write property test for the validator
    - **Property 7: Validator accepts only well-formed Study_Sets**
    - **Validates: Requirements 2.3, 2.4**

  - [ ]* 5.3 Write unit tests for retry behavior
    - Mocked AI client that fails once then succeeds, and one that fails twice
    - _Requirements: 2.5, 2.6_

- [x] 6. Implement API route (`app/api/generate/route.ts`)
  - Accept multipart (file) or JSON (`{ text }`)
  - Run `processInput` then `generateStudySet`
  - Return the Study_Set (with `truncated` flag) or a structured error with a short message
  - Never include the API key in any response
  - _Requirements: 1.4, 1.5, 1.6, 1.7, 2.1, 2.6, 2.8_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Build the UI
  - [x] 8.1 Create the app shell, input view, and state handling
    - Page state loads saved data via `load()` and shows a banner if the data was corrupt
    - Input view has one file selector, one text field, and one generate button
    - While the request is in flight, show a progress indicator and disable the button
    - On error, show the message and keep the input text
    - On success, save the Study_Set with all cards in box 1 and show it
    - One navigation bar for Notes, Quiz, and Cheat Sheet; a delete control with confirmation for each saved Study_Set
    - Basic responsive CSS (360 px to 1440 px) with text contrast of at least 4.5:1
    - _Requirements: 1.8, 2.2, 2.6, 2.7, 5.1, 6.1, 6.4, 6.5, 7.1, 7.2, 7.4, 7.5_

  - [x] 8.2 Create Notes and Cheat Sheet views
    - Notes: titled list of headed sections with bullets
    - Cheat Sheet: compact layout and a print button that calls `window.print()`
    - `@media print` CSS hides navigation and fits one A4 page
    - _Requirements: 3.2, 4.2, 4.3_

  - [x] 8.3 Create Quiz view
    - Show five labeled boxes with card counts
    - Start a session: increment `sessionNumber`, select due cards, shuffle them, present one at a time
    - On answer: show correct/incorrect, the correct option, and the explanation; call `recordAnswer` and `save` before the next card
    - Keyboard-only answering (focusable options, Enter/number keys)
    - End-of-session summary with correct count, incorrect count, and box counts
    - When no cards are due, show box counts and a button to start a session with all cards
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.7, 5.8, 5.9, 5.10, 7.3, 7.6_

  - [x] 8.4 Wire views into the page
    - Render the three views from the navigation bar for the active Study_Set
    - Pass state and persistence callbacks to the Quiz view
    - _Requirements: 7.1, 6.1_

- [ ] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each property test goes in its own test file to avoid edit conflicts
- UI requirements (contrast, no horizontal scroll, keyboard use, print layout) are checked by hand, since they are not suited to property tests

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "3.2", "3.3", "4.2", "4.3", "5.2", "5.3", "6"] },
    { "id": 3, "tasks": ["7"] },
    { "id": 4, "tasks": ["8.1"] },
    { "id": 5, "tasks": ["8.2", "8.3"] },
    { "id": 6, "tasks": ["8.4"] },
    { "id": 7, "tasks": ["9"] }
  ]
}
```
