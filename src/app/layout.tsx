import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import type { ReactNode } from "react";

import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-bricolage",
  weight: "variable",
});

export const metadata: Metadata = {
  title: {
    default: "Fieldnote — thoughtful outreach",
    template: "%s · Fieldnote",
  },
  description:
    "A private workspace for finding good-fit businesses and preparing thoughtful introductions.",
  applicationName: "Fieldnote",
  appleWebApp: {
    capable: true,
    title: "Fieldnote",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className={bricolageGrotesque.variable}>{children}</body>
    </html>
  );
}
