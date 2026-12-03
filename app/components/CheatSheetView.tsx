"use client";

import type { CheatSheet } from "../../lib/types";

export default function CheatSheetView({ cheatSheet }: { cheatSheet: CheatSheet }) {
  return (
    <article className="cheat-view" aria-labelledby="cheat-title">
      <div className="cheat-toolbar no-print">
        <button type="button" className="primary" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <h3 id="cheat-title">{cheatSheet.title || "Cheat Sheet"}</h3>
      <div className="cheat-grid">
        {cheatSheet.sections.map((section, i) => (
          <section key={i} className="cheat-section">
            <h4>{section.heading}</h4>
            <ul>
              {section.bullets.map((bullet, j) => (
                <li key={j}>{bullet}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </article>
  );
}
