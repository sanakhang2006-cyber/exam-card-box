import type { QuizSessionRecord } from "../../lib/types";

export interface HistoryViewProps {
  /** Sessions to show, newest first. */
  sessions: QuizSessionRecord[];
}

export default function HistoryView({ sessions }: HistoryViewProps) {
  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading">Quiz history</h2>
      {sessions.length === 0 ? (
        <p className="muted">No quizzes completed yet</p>
      ) : (
        <ul className="saved-list">
          {sessions.map((s) => (
            <li key={s.id}>
              <span className="title">
                {s.studySetTitle}{" "}
                <span className="muted">({new Date(s.completedAt).toLocaleString()})</span>
              </span>
              <span>
                {s.correct}/{s.answered}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
