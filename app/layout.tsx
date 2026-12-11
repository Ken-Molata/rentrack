import type { Metadata } from "next";
import "./rt.css";
import { Toaster } from "@/components/Toaster";

export const metadata: Metadata = { title: "RentTrack" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Inter from Google Fonts as in the screens; the CSS falls back to system fonts when offline. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Toaster>{children}</Toaster>
      </body>
    </html>
  );
}
