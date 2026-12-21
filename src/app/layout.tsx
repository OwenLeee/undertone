import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "@/styles/base.css";
import "@/styles/browse.css";
import "@/styles/liked.css";
import "@/styles/chat.css";

const familjen = localFont({
  src: "../fonts/familjen-grotesk-latin.woff2",
  weight: "400 700",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const description =
  "A voice-first dating demo. Listen to six fictional people, like a voice, then chat. Every voice and every person is AI-generated.";

export const metadata: Metadata = {
  metadataBase: new URL("https://undertone.owenlee.dev"),
  title: "Undertone: Hear someone before you meet them.",
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Undertone", title: "Hear someone before you meet them.", description, url: "/" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={familjen.className}>
      <body>{children}</body>
    </html>
  );
}
