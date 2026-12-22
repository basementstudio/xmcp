import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/social-image";
import "./globals.css";
import { Metadata } from "next";
import { Geist, Geist_Mono, EB_Garamond } from "next/font/google";
import localFont from "next/font/local";
import { SITE_URL } from "@/lib/base-url";

const siteSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const siteDisplay = localFont({
  src: "./fonts/Adhesion-Regular.woff2",
  variable: "--font-display",
  weight: "400",
  style: "normal",
  display: "swap",
});

const siteSerif = EB_Garamond({
  variable: "--font-editorial-serif",
  subsets: ["latin"],
  weight: "400",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "xmcp — The TypeScript MCP framework",
  description:
    "Build MCP servers in TypeScript with file-based tools, Zod validation, authentication integrations, and HTTP or STDIO transports. Start with xmcp.",
  keywords: [
    "xmcp",
    "MCP",
    "Model Context Protocol",
    "TypeScript",
    "MCP framework",
    "MCP server",
    "AI tools",
    "LLM tools",
  ],
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    siteName: "xmcp",
    images: DEFAULT_OG_IMAGE,
    url: "https://xmcp.dev",
    type: "website",
    locale: "en_US",
    title: "xmcp — The TypeScript MCP framework",
    description:
      "Build MCP servers in TypeScript with file-based tools, Zod validation, authentication integrations, and HTTP or STDIO transports. Start with xmcp.",
  },
  twitter: {
    card: "summary_large_image",
    site: "@xmcp_dev",
    creator: "@xmcp_dev",
    title: "xmcp — The TypeScript MCP framework",
    description:
      "Build MCP servers in TypeScript with file-based tools, Zod validation, authentication integrations, and HTTP or STDIO transports. Start with xmcp.",
    images: DEFAULT_TWITTER_IMAGE,
  },
  manifest: "/site.webmanifest",
  appleWebApp: {
    title: "xmcp",
  },
  // No root-level alternates.canonical: it would be inherited verbatim by any
  // route that doesn't set its own (404, /terminal), claiming they are the
  // homepage. Every indexable page sets its own canonical.
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // RootProvider's next-themes script sets theme attributes before hydration.
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta
          name="theme-color"
          content="#fdfdfc"
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content="#000000"
          media="(prefers-color-scheme: dark)"
        />
      </head>
      <body
        className={`${siteSans.variable} ${siteDisplay.variable} ${siteSerif.variable} ${geistMono.variable} antialiased min-h-[100dvh] flex flex-col`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-brand-black focus:text-brand-white focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
