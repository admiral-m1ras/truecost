import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

const DESCRIPTION =
  "Upload your college financial aid letters. TrueCost separates real grants from loans, adds the costs a letter leaves out, and shows what you pay over four years.";

export const metadata: Metadata = {
  metadataBase: new URL("https://truecost-iota-steel.vercel.app"),
  title: "TrueCost: what college really costs",
  description: DESCRIPTION,
  openGraph: {
    title: "TrueCost: what college really costs",
    description: DESCRIPTION,
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "TrueCost: what college really costs", description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#f2eee6",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
