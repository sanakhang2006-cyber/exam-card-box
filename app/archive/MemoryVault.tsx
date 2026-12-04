"use client";

import { type CSSProperties, type KeyboardEvent } from "react";
import type { StudySetEntry } from "@/lib/types";
import ArchiveSidebar, { type ArchiveView } from "./ArchiveSidebar";
import ExamCards from "./vault/ExamCards";
import StudyNotes from "./vault/StudyNotes";
import styles from "./vault.module.css";

export type VaultTab = "cards" | "notes";

const DUST = Array.from({ length: 18 }, (_, i) => ({
  x: `${(i * 41 + 7) % 100}%`,
  d: `${18 + ((i * 7) % 14)}s`,
  delay: `${-((i * 5) % 18)}s`,
}));

const TABS: { id: VaultTab; label: string }[] = [
  { id: "cards", label: "EXAM CARD COLLECTION" },
  { id: "notes", label: "ANCIENT STUDY NOTES" },
];

export interface MemoryVaultProps {
  entry: StudySetEntry | null;
  sets: StudySetEntry[];
  tab: VaultTab;
  onTab: (tab: VaultTab) => void;
  onSelectSet: (id: string) => void;
  onNavigate: (view: ArchiveView) => void;
}

export default function MemoryVault({ entry, sets, tab, onTab, onSelectSet, onNavigate }: MemoryVaultProps) {
  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = tab === "cards" ? "notes" : "cards";
    onTab(next);
    document.getElementById(`vault-tab-${next}`)?.focus();
  }

  return (
    <div className={styles.page}>
      <div className={styles.lantern} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogBack}`} aria-hidden="true" />
      <div className={`${styles.fog} ${styles.fogFront}`} aria-hidden="true" />
      <div className={styles.dustLayer} aria-hidden="true">
        {DUST.map((p, i) => (
          <span key={i} className={styles.dust} style={{ "--x": p.x, "--d": p.d, "--delay": p.delay } as CSSProperties} />
        ))}
      </div>
      <div className={styles.vignette} aria-hidden="true" />

      <ArchiveSidebar current="vault" hasActive={!!entry} onNavigate={onNavigate} />

      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>MEMORY VAULT</h1>
            <p className={styles.sub}>
              {entry ? entry.studySet.notes.title || "Untitled" : "Explore your resurrected notes and exam cards."}
            </p>
          </div>
          {sets.length > 1 && entry && (
            <label className={styles.setPicker}>
              <span>Study set</span>
              <select value={entry.studySet.id} onChange={(e) => onSelectSet(e.target.value)}>
                {sets.map(({ studySet }) => (
                  <option key={studySet.id} value={studySet.id}>
                    {studySet.notes.title || "Untitled"}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>

        {!entry ? (
          <div className={styles.empty}>
            <h3>NO TOME SELECTED</h3>
            <p>Resurrect a lecture first, or choose a study set from the dashboard.</p>
            <button type="button" className={styles.actionBtn} onClick={() => onNavigate("input")}>
              OPEN THE RESURRECTION CHAMBER
            </button>
          </div>
        ) : (
          <>
            <div className={styles.tabs} role="tablist" aria-label="Memory Vault" onKeyDown={onTabKey}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  id={`vault-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  aria-controls={`vault-panel-${t.id}`}
                  tabIndex={tab === t.id ? 0 : -1}
                  className={`${styles.tab} ${tab === t.id ? styles.tabActive : ""}`}
                  onClick={() => onTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div id={`vault-panel-${tab}`} role="tabpanel" aria-labelledby={`vault-tab-${tab}`}>
              {tab === "cards" ? <ExamCards entry={entry} /> : <StudyNotes entry={entry} />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
