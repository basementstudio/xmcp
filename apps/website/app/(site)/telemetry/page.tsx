import { TelemetryContent, telemetryIntro } from "@/content/telemetry";
import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/social-image";
import type { Metadata } from "next";
import { DocsBody } from "@/components/layout/page";
import { JsonLd } from "@/components/seo/json-ld";
import { getBreadcrumbSchema } from "@/lib/structured-data";
import { SITE_URL } from "@/lib/base-url";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Telemetry - xmcp",
  description:
    "xmcp collects anonymous build and run telemetry to prioritize transport, adapter, and compiler fixes. Learn exactly what we collect, why it matters, and how to opt out at any time.",
  alternates: {
    canonical: "https://xmcp.dev/telemetry",
    types: { "text/markdown": `${SITE_URL}/telemetry.md` },
  },
  openGraph: {
    title: "Telemetry - xmcp",
    description:
      "xmcp collects anonymous build and run telemetry to prioritize transport, adapter, and compiler fixes. Learn exactly what we collect, why it matters, and how to opt out at any time.",
    url: "https://xmcp.dev/telemetry",
    siteName: "xmcp",
    type: "website",
    locale: "en_US",
    images: DEFAULT_OG_IMAGE,
  },
  twitter: {
    card: "summary_large_image",
    title: "Telemetry - xmcp",
    description:
      "xmcp collects anonymous build and run telemetry to prioritize transport, adapter, and compiler fixes. Learn exactly what we collect, why it matters, and how to opt out at any time.",
    images: DEFAULT_TWITTER_IMAGE,
  },
};

export default function TelemetryPage() {
  return (
    <main id="main-content" className="site-page-grid">
      <JsonLd
        data={getBreadcrumbSchema(
          [
            { name: "Home", url: "/" },
            { name: "Telemetry", url: "/telemetry" },
          ],
          SITE_URL
        )}
      />
      <article className="site-article-content">
        <header className="flex flex-col gap-4">
          <h1 className="display font-medium text-white">Telemetry</h1>
          <p>{telemetryIntro}</p>
        </header>
        <DocsBody className="w-full">
          <TelemetryContent />
        </DocsBody>
      </article>
    </main>
  );
}
