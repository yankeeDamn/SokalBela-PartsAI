import type { Metadata } from "next";
import { Footer, Header } from "@/components/Identity";
import "./globals.css";
import "./experience.css";

export const metadata: Metadata = {
  title: { default: "SokalBela Parts AI", template: "%s · SokalBela Parts AI" },
  description:
    "Automotive parts discovery for Indian heavy commercial vehicles, trailers and tippers.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
