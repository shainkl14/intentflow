import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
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
  title: "Stellar Intent · Solver Network",
  description: "Intent-centric swap routing across SDEX and Soroban liquidity",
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
