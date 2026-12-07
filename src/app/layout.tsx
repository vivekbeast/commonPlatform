import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CommonGround · Cold emails to Indian startup founders",
  description:
    "Upload your resume, see which Indian startup founders you share something with, and send each a short, true email.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,500..800&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
