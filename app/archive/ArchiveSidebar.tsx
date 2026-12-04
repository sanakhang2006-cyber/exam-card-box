"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./chamber.module.css";

/** Views of /archive that the sidebar can open. */
export type ArchiveView = "input" | "cards" | "notes" | "quiz" | "cheat" | "history";

function NavIcon({ name }: { name: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "dashboard":
      return (<svg {...common}><path d="M4 20V10l8-6 8 6v10" /><path d="M9 20v-6h6v6" /></svg>);
    case "upload":
      return (<svg {...common}><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></svg>);
    case "notes":
      return (<svg {...common}><path d="M5 4h10l4 4v12H5z" /><path d="M9 12h6M9 16h6" /></svg>);
    case "quiz":
      return (<svg {...common}><path d="M6 3l12 0-2 9 2 9H6l2-9z" /><path d="M10 12h4" /></svg>);
    case "cheat":
      return (<svg {...common}><path d="M6 3h12v18l-6-4-6 4z" /></svg>);
    case "history":
      return (<svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>);
    default:
      return (<svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
  }
}

export interface ArchiveSidebarProps {
  /** The page this sidebar sits on, shown as the active item. */
  current: "input" | "vault" | "quiz" | "cheat";
  /** Disables navigation, for example while a resurrection is running. */
  disabled?: boolean;
  hasActive: boolean;
  onNavigate: (view: ArchiveView) => void;
}

/** The sidebar shared by the Resurrection Chamber and the Memory Vault (same look as the dashboard). */
export default function ArchiveSidebar({ current, disabled = false, hasActive, onNavigate }: ArchiveSidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const items: { label: string; icon: string; view: ArchiveView; needsSet?: boolean; here: boolean }[] = [
    { label: "Resurrection Chamber", icon: "upload", view: "input", here: current === "input" },
    { label: "Exam Cards / Notes", icon: "notes", view: "cards", needsSet: true, here: current === "vault" },
    { label: "Nightmare Quiz", icon: "quiz", view: "quiz", needsSet: true, here: current === "quiz" },
    { label: "Survival Cheat Sheet", icon: "cheat", view: "cheat", needsSet: true, here: current === "cheat" },
    { label: "History", icon: "history", view: "history", here: false },
  ];

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brandRow}>
        <Link href="/" className={styles.brand}>THE HAUNTED ARCHIVE</Link>
        <button
          type="button"
          className={styles.menuToggle}
          aria-expanded={menuOpen}
          aria-controls="archive-nav"
          onClick={() => setMenuOpen((o) => !o)}
        >
          <NavIcon name="menu" />
          <span className={styles.srOnly}>Menu</span>
        </button>
      </div>
      <nav id="archive-nav" aria-label="Archive" className={`${styles.nav} ${menuOpen ? styles.navOpen : ""}`}>
        <ul>
          <li>
            <Link href="/dashboard" className={styles.navItem}>
              <NavIcon name="dashboard" />
              <span>Dashboard</span>
            </Link>
          </li>
          {items.map((item) => (
            <li key={item.label}>
              {item.here ? (
                <span className={`${styles.navItem} ${styles.navActive}`} aria-current="page">
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.navItem}
                  disabled={disabled || (item.needsSet && !hasActive)}
                  onClick={() => onNavigate(item.view)}
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
