import type { ReactNode } from "react";
import { Cinzel } from "next/font/google";

// Gothic display font for headings (same setup as the dashboard; self-hosted by next/font, OFL licensed).
const display = Cinzel({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

export default function ArchiveLayout({ children }: { children: ReactNode }) {
  return <div className={display.variable}>{children}</div>;
}
