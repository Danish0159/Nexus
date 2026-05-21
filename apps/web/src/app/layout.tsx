import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Team Workspace — Learning Lab",
  description: "Backend mastery learning project",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
