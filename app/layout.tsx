import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Caveat, DM_Sans, Permanent_Marker } from "next/font/google";
import "./globals.css";

// Body text: clean and easy to read.
const dmSans = DM_Sans({ variable: "--font-dm", subsets: ["latin"] });
// Big titles only: a bold marker pen.
const marker = Permanent_Marker({ variable: "--font-marker-loaded", subsets: ["latin"], weight: "400" });
// Small hand-written notes.
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"] });

const SITE = process.env.APP_URL ?? "https://sema-ai-beta.vercel.app";
const DESCRIPTION =
  "Call Sema in Kiswahili, English or Sheng. Get answers by voice, steps by SMS, picture guides and rumour checks — no smartphone needed.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Sema AI — Your AI helper. One call away.",
  description: DESCRIPTION,
  applicationName: "Sema AI",
  keywords: ["Sema AI", "AI Kenya", "msaidizi wa AI", "Kiswahili AI", "voice assistant Kenya", "kilimo", "afya"],
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Sema AI",
    title: "Sema AI — Msaidizi wako wa AI. Simu moja tu.",
    description: DESCRIPTION,
    locale: "sw_KE",
    alternateLocale: ["en_KE"],
  },
  twitter: { card: "summary_large_image", title: "Sema AI — Your AI helper. One call away.", description: DESCRIPTION },
  appleWebApp: { capable: true, title: "Sema", statusBarStyle: "black-translucent" },
};

// Helps Google show Sema as an app in search.
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Sema AI",
  url: SITE,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any",
  inLanguage: ["sw", "en"],
  description: DESCRIPTION,
  offers: { "@type": "Offer", price: "0", priceCurrency: "KES" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#24130c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sw" className={`${dmSans.variable} ${marker.variable} ${caveat.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
        {children}
        {/* Vercel Web Analytics: counts visitors without cookies. Only runs on Vercel, not in dev. */}
        <Analytics />
      </body>
    </html>
  );
}
