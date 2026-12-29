import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "I Was Novelty | Listening Room", description: "Band listening and feedback.", robots: { index: false, follow: false } };
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
