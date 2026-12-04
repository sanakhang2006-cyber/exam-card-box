import type { ReactNode } from "react";
import { Cinzel } from "next/font/google";

// Gothic display font for dashboard headings only (self-hosted by next/font, OFL licensed).
const display = Cinzel({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <div className={display.variable}>{children}</div>;
}
