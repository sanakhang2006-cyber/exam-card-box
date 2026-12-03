import type { NotesPage } from "../../lib/types";

export default function NotesView({ notes }: { notes: NotesPage }) {
  return (
    <article className="notes-view" aria-labelledby="notes-title">
      <h3 id="notes-title">{notes.title || "Notes"}</h3>
      {notes.sections.map((section, i) => (
        <section key={i} className="notes-section">
          <h4>{section.heading}</h4>
          <ul>
            {section.bullets.map((bullet, j) => (
              <li key={j}>{bullet}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
