// src/app/layout.tsx

import type { Metadata } from "next";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SITE_NAME, siteOrigin } from "../lib/site";
import { APPLY_THEME } from "../lib/theme";
import { Archivo, JetBrains_Mono } from "next/font/google";
import ClassroomVisit from "../components/ClassroomVisit";
import { SavePendingRun } from "../components/SavePendingRun";
import { DocumentLanguage } from "../components/DocumentLanguage";
import GoogleAnalytics from "../components/GoogleAnalytics";
import { ApolloWrapper } from "../components/ApolloWrapper";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import "./styles/global.css";

// Both are variable fonts, so the whole 100-900 axis arrives in one file and no
// `weight` is needed. The design caps usage at 600 — nothing here should reach
// for `font-bold`.
const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

/**
 * Every route inherited one title and one description, so every page looked
 * identical in a search result and a shared link unfurled as a bare domain.
 *
 * `metadataBase` is what makes the relative opengraph-image resolve to an
 * absolute URL — without it the og:image tag points at nothing a crawler can
 * fetch. `title.template` lets each route set only its own half.
 */
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: {
    default: "Free Part 107 Practice Tests for the FAA Drone License",
    template: `%s · ${SITE_NAME}`,
  },
  description:
    "Free Part 107 practice tests for the FAA remote pilot certificate. " +
    "Timed runs across all 12 knowledge areas, answers explained, and " +
    "per-domain accuracy tracking. No account needed to start.",
  applicationName: SITE_NAME,
  keywords: [
    "Part 107",
    "Part 107 practice test",
    "FAA drone license",
    "remote pilot certificate",
    "drone pilot exam",
    "UAS knowledge test",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "Free Part 107 Practice Tests for the FAA Drone License",
    description:
      "Timed Part 107 practice runs across all 12 knowledge areas, with " +
      "every answer explained. No account needed to start.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Free Part 107 Practice Tests for the FAA Drone License",
    description:
      "Timed Part 107 practice runs, every answer explained. No account " +
      "needed to start.",
  },
  robots: { index: true, follow: true },
  // Proves ownership to Search Console. Google re-checks it, so removing it
  // loses the property.
  verification: { google: "Tyg0OqCkHRfN-ZqCuWED1hjt3nj1_S1d1Vz9zlnS_j0" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  return (
    // The theme script below adds an attribute React did not render.
    <html
      lang="en"
      className={`${archivo.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME }} />
        {GA_MEASUREMENT_ID && (
          // Queues the first page_view, then fetches the library. Two things
          // here are deliberate:
          //
          // `config` is called here and not in an effect that looks for
          // `window.gtag`: such an effect finds nothing on a cold load and never
          // retries, which dropped the landing hit. dataLayer keeps the call
          // until the library arrives. The address goes with it, or a visitor
          // who has moved on by then is recorded as landing on the second page.
          // Not the part after #, which on /reset-password is the token.
          //
          // The library is added by hand and not with <Script src>: Next would
          // preload that one, and its 180 KB then competed with the page's own
          // code, so on a slow phone every button took longer to work.
          <Script id="gtag-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}', {
                page_location: location.origin + location.pathname + location.search
              });
              var library = document.createElement('script');
              library.async = true;
              library.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}';
              document.head.appendChild(library);
            `}
          </Script>
        )}
      </head>
      <body className="flex flex-col min-h-screen bg-ink-900 text-bone-100">
        <ApolloWrapper>
          <DocumentLanguage />
          <Navbar />
          <SavePendingRun />
          <GoogleAnalytics />
          <ClassroomVisit />
          {/*
            `main` is deliberately full-bleed: the nav is a sticky 64px bar and
            the landing hero runs edge to edge on the survey grid. Each page
            supplies its own `max-w-*` container and padding.
          */}
          <main className="grow">{children}</main>
          <Analytics />
          <SpeedInsights />
          <Footer />
        </ApolloWrapper>
      </body>
    </html>
  );
}
