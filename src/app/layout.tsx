import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Codebase Haunted Map — Gothic Blueprint & Kiro Spec Exorcist",
  description:
    "Map any public GitHub repository into a dual-layer Gothic castle floorplan in seconds, surface architectural ghosts, and export EARS-compliant .kiro/specs bundles.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="h-screen w-screen overflow-hidden bg-[#090812] text-slate-50 selection:bg-purple-500/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
