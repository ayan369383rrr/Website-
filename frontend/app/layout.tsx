import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ClipGenius AI",
  description: "Generate viral-ready short clips from long YouTube videos.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
