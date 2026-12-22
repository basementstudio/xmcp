import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/social-image";
import type { Metadata } from "next";
import { ContentCard } from "@/components/ui/content-card";
import { description, getComparisons, heading } from "@/app/compare/guides";
import { SITE_URL } from "@/lib/base-url";
import { JsonLd } from "@/components/seo/json-ld";
import { getBreadcrumbSchema } from "@/lib/structured-data";

const title = `${heading} | xmcp`;
export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: `${SITE_URL}/compare`,
    types: { "text/markdown": `${SITE_URL}/compare.md` },
  },
  openGraph: {
    images: DEFAULT_OG_IMAGE,
    title,
    description,
    url: `${SITE_URL}/compare`,
    type: "website",
  },
  twitter: {
    images: DEFAULT_TWITTER_IMAGE,
    title,
    description,
    card: "summary_large_image",
  },
};

export default function ComparePage() {
  const posts = getComparisons();
  return (
    <main id="main-content" className="site-page-grid">
      <JsonLd
        data={[
          getBreadcrumbSchema(
            [
              { name: "Home", url: "/" },
              { name: heading, url: "/compare" },
            ],
            SITE_URL
          ),
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: title,
            description,
            url: `${SITE_URL}/compare`,
            mainEntity: {
              "@type": "ItemList",
              itemListElement: posts.map((post, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: post.title,
                url: `${SITE_URL}/blog/${post.slug}`,
              })),
            },
          },
        ]}
      />
      <div className="site-listing">
        <div className="listing-intro">
          <p className="eyebrow">The field guides / Comparisons</p>
          <h1 className="display">{heading}</h1>
          <p className="listing-description">{description}</p>
        </div>
        <div className="site-card-grid">
          {posts.map((post) => (
            <ContentCard key={post.slug} href={`/blog/${post.slug}`}>
              <h2 className="site-card-title">{post.title}</h2>
              <p className="site-card-description">
                {post.description ?? post.summary}
              </p>
            </ContentCard>
          ))}
        </div>
      </div>
    </main>
  );
}
