import type { Metadata } from "next";
import { Geist, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "OpenUI Device Kit — Generative UI for real devices",
  description:
    "Stream OpenUI Lang into native LVGL widgets. Independent C++17 LVGL 9.4 renderer with incremental streaming and local edit recovery.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${ibmPlexMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#080808] text-[#EDEDEB] selection:bg-[#38BDF8]/20 selection:text-[#EDEDEB] flex flex-col">
        {children}
      </body>
    </html>
  );
}
