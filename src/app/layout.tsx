import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Sifter — Chart Database Filter & Ephemeris Tool",
  description:
    "Local-first browser tool for batch-enriching, filtering, and analyzing birth chart databases across retrogrades, stations, eclipses, aspects, dignities, and prenatal lunations.",
  openGraph: {
    title: "The Sifter — Chart Database Filter & Ephemeris Tool",
    description:
      "Local-first browser tool for batch-enriching, filtering, and analyzing birth chart databases across retrogrades, stations, eclipses, aspects, dignities, and prenatal lunations.",
    url: "https://thesifter.vercel.app/",
    siteName: "The Sifter",
    type: "website",
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('sifter-theme') || localStorage.getItem('fieldwork-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased selection:bg-[#3d4a63]/20 dark:selection:bg-[#8ea2c4]/25">
        {children}
      </body>
    </html>
  );
}
