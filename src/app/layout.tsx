import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { DISCLAIMER, SITE_NAME } from "@/lib/config";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

export const metadata: Metadata = {
  title: SITE_NAME,
  description:
    "AI discovery engine analysing public conversations about booking home services in India.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line px-4 py-4 text-center text-sm text-muted">
          {DISCLAIMER}
        </footer>
      </body>
    </html>
  );
}
