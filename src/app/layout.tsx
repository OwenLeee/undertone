import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

const description =
  "A voice-first dating demo. Listen to six fictional people, like a voice, then chat. Every voice and every person is AI-generated.";

export const metadata: Metadata = {
  metadataBase: new URL("https://undertone.owenlee.dev"),
  title: "Undertone: Hear someone before you meet them.",
  description,
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
