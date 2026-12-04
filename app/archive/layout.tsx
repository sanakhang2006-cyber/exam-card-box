import type { ReactNode } from "react";
import { Cinzel, Pirata_One } from "next/font/google";

// Gothic display font for headings (same setup as the dashboard; self-hosted by next/font, OFL licensed).
const display = Cinzel({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

// Blackletter display font for the Nightmare Arena headings only (OFL licensed). Not preloaded,
// so the other archive pages do not download it.
const arena = Pirata_One({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-arena",
});

export default function ArchiveLayout({ children }: { children: ReactNode }) {
  return <div className={`${display.variable} ${arena.variable}`}>{children}</div>;
}
