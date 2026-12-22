import { PersistentHero } from "@/components/home/hero/persistent-hero";
import { Analytics } from "@vercel/analytics/next";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { RootProvider } from "fumadocs-ui/provider";
import DefaultSearchDialog from "@/components/search/search-default";
import Script from "next/script";
import { Prefooter } from "@/components/layout/prefooter";
import { Toaster } from "@/components/ui/toaster";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { JsonLd } from "@/components/seo/json-ld";
import { WebMCPProvider } from "@/components/ai/webmcp-provider";
import { SITE_URL } from "@/lib/base-url";
import { getOrganizationSchema, getWebSiteSchema } from "@/lib/structured-data";
import { ModeToggle } from "@/components/layout/mode-toggle";

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <JsonLd
        data={[getOrganizationSchema(SITE_URL), getWebSiteSchema(SITE_URL)]}
      />
      <RootProvider
        theme={{ defaultTheme: "system", enableSystem: true }}
        search={{
          SearchDialog: DefaultSearchDialog,
          options: {
            links: [
              ["Getting Started", "/docs"],
              ["Configuration", "/docs/configuration/custom-directories"],
              ["Core Concepts", "/docs/core-concepts/tools"],
              ["Authentication", "/docs/authentication/api-key"],
              ["Integrations", "/integrations"],
              ["MCP guides", "/guides"],
              ["Deployment", "/docs/deployment/vercel"],
            ],
          },
        }}
      >
        <PersistentHero>
          <Header />
          {children}
          <Prefooter />
          <Footer />
          <Toaster />
          <ModeToggle mode="human" />
        </PersistentHero>
      </RootProvider>
      <WebMCPProvider />
      <Analytics />
      <SpeedInsights />
      {/* Google tag (gtag.js) */}
      <Script
        async
        src="https://www.googletagmanager.com/gtag/js?id=G-1H605RJV2K"
      />
      <Script id="gtag-init">
        {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', 'G-1H605RJV2K');
          `}
      </Script>
      <Script
        async
        src="https://analytics.ahrefs.com/analytics.js"
        data-key="3RwN0TIK29DoT05/h0pY1g"
      />
    </>
  );
}
