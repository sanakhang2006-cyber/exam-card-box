export interface Section {
  heading: string;
  bullets: string[];
}

export interface NotesPage {
  title: string;
  sections: Section[]; // ≤ 400 words total
}

export interface CheatSheet {
  title: string;
  sections: Section[]; // ≤ 300 words total
}

export interface QuizCard {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface StudySet {
  id: string;
  createdAt: string; // ISO timestamp
  notes: NotesPage;
  cheatSheet: CheatSheet;
  quizCards: QuizCard[]; // exactly 10
}

export interface BoxState {
  [quizCardId: string]: { box: 1 | 2 | 3 | 4 | 5 };
}

export interface StudySetEntry {
  studySet: StudySet;
  boxState: BoxState;
  sessionNumber: number; // sessions started for this Study_Set, starts at 0
  /** Cheat sheet section indexes marked "Reviewed". Optional: older saved data has no such field. */
  reviewedSections?: number[];
}

/** One finished quiz session, saved when the session summary is shown. */
export interface QuizSessionRecord {
  id: string;
  completedAt: string; // ISO timestamp
  studySetId: string;
  studySetTitle: string;
  answered: number;
  correct: number;
}

export interface StoredData {
  version: 1;
  studySets: StudySetEntry[];
  /** Optional so data saved before quiz history existed still loads. */
  sessions?: QuizSessionRecord[];
}
