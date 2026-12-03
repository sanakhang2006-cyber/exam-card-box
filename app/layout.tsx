import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Exam Card Box",
  description: "Turn notes into a study set with Leitner-box quizzes.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
