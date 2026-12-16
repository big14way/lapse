import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import "./globals.css";

const description =
  "Lapse shows a Stellar account holder every app that can still spend their tokens, for how much and until which ledger, and switches them all off with one signature.";

export const metadata: Metadata = {
  title: "Lapse: see and close token allowances on Stellar",
  description,
  openGraph: { title: "Lapse", description, type: "website" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        {/* Geist comes with the build. General Sans, the display face, is served by Fontshare. */}
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
