import type { CSSProperties, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Syne, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  display: "swap",
});

const display = Syne({
  subsets: ["latin"],
  variable: "--font-display-loaded",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono-loaded",
  display: "swap",
});

export const metadata: Metadata = {
  title: "IntentFlow · Solver Network",
  description: "Intent-centric swap routing across SDEX and Soroban liquidity",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "IntentFlow",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#1f5a7a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const fontVars = {
    "--font-sans": "var(--font-sans-loaded), 'Segoe UI', sans-serif",
    "--font-display": "var(--font-display-loaded), var(--font-sans-loaded), sans-serif",
    "--font-mono": "var(--font-mono-loaded), ui-monospace, monospace",
  } as CSSProperties;

  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body className="min-h-screen antialiased" style={fontVars}>
        {children}
      </body>
    </html>
  );
}
