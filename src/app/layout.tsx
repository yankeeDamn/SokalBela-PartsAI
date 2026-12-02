import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SokalBela Parts AI",
  description:
    "Verified automotive data, intelligent parts discovery and smart procurement in one connected platform.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
