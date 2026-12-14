import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fieldwork — Astrological Research & Database Workbench",
  description:
    "Local-first astrological research workbench for batch-enriching, searching, and statistically analyzing birth chart collections across retrogrades, stations, eclipses, and prenatal lunations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-stone-50 text-stone-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
