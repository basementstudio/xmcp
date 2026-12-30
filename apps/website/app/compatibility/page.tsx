import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_URL } from "@/lib/base-url";
import { DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE } from "@/lib/social-image";
import { getBreadcrumbSchema } from "@/lib/structured-data";
import {
  FEATURES,
  INACCESSIBLE_CLIENTS,
  MAINTENANCE_STEPS,
  PAGE,
  RELATED_LINKS,
  STATUS_DEFINITIONS,
  SURFACES,
  VERIFIED_RUNS,
  verifiedRunOf,
} from "./data";
import {
  REVIEW_INTERVAL_DAYS,
  isReviewOverdue,
  isVerified,
  statusText,
  latestReview,
  reviewDueOn,
  runMeta,
  sourceMeta,
  surfaceAnchor,
  sourcesOf,
} from "./support";
import type { Support, Surface } from "./types";
import "./compatibility.css";

export const dynamic = "force-static";

const PAGE_URL = `${SITE_URL}${PAGE.path}`;
const title = `${PAGE.heading} | xmcp`;

export const metadata: Metadata = {
  title,
  description: PAGE.description,
  alternates: {
    canonical: PAGE_URL,
    types: { "text/markdown": `${SITE_URL}${PAGE.path}.md` },
  },
  openGraph: {
    title,
    description: PAGE.description,
    url: PAGE_URL,
    siteName: "xmcp",
    type: "website",
    locale: "en_US",
    images: DEFAULT_OG_IMAGE,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: PAGE.description,
    images: DEFAULT_TWITTER_IMAGE,
  },
};

function StatusLabel({ support }: { support: Support }) {
  return (
    <span className="compat-status" data-status={support.status}>
      {statusText(support)}
      {isVerified(support) ? (
        <span className="compat-verified"> (verified)</span>
      ) : null}
    </span>
  );
}

function ScrollRegion({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className="site-table-scroll compat-scroll"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

function Overview() {
  return (
    <ScrollRegion label="Overview table, scrolls horizontally">
      <table className="site-table compat-table compat-overview">
        <caption className="sr-only">
          Support status for each MCP feature by client
        </caption>
        <thead>
          <tr>
            <th scope="col">Feature</th>
            {SURFACES.map((surface) => (
              <th scope="col" key={surface.id}>
                {surface.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FEATURES.map((feature) => (
            <tr key={feature.id}>
              <th scope="row">{feature.label}</th>
              {SURFACES.map((surface) => (
                <td key={surface.id} data-head={surface.name}>
                  <StatusLabel support={surface.support[feature.id]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

function Evidence({ support }: { support: Support }) {
  const sources = sourcesOf(support);
  const run = verifiedRunOf(support);
  if (sources.length === 0 && !run) {
    return <span className="compat-muted">No official source found</span>;
  }
  return (
    <ul className="compat-sources">
      {sources.map((source) => (
        <li key={source.url}>
          <a href={source.url}>{source.title}</a>{" "}
          <span className="compat-muted">{sourceMeta(source)}</span>
        </li>
      ))}
      {run ? (
        <li>
          <a href="#verified-runs">Verified run</a>{" "}
          <span className="compat-muted">{runMeta(run)}</span>
        </li>
      ) : null}
    </ul>
  );
}

function SurfaceSection({ surface }: { surface: Surface }) {
  const overdue = isReviewOverdue(surface);
  return (
    <section
      id={surfaceAnchor(surface)}
      aria-labelledby={`${surfaceAnchor(surface)}-title`}
      className="scroll-mt-24"
    >
      <h2 id={`${surfaceAnchor(surface)}-title`}>{surface.name}</h2>
      <p>{surface.summary}</p>
      <dl className="compat-facts">
        <div>
          <dt>Setup</dt>
          <dd>
            <a href={surface.setup.url}>{surface.setup.title}</a>
          </dd>
        </div>
        <div>
          <dt>Scope</dt>
          <dd>{surface.scope}</dd>
        </div>
        <div>
          <dt>Reviewed</dt>
          <dd>
            <time dateTime={surface.reviewedOn}>{surface.reviewedOn}</time>
            {", review by "}
            <time dateTime={reviewDueOn(surface)}>{reviewDueOn(surface)}</time>
            {overdue ? <strong> (review overdue)</strong> : null}
          </dd>
        </div>
      </dl>
      <ScrollRegion label={`${surface.name} details`}>
        <table className="site-table compat-table">
          <caption className="sr-only">
            {surface.name}: support, details and evidence for each feature
          </caption>
          <thead>
            <tr>
              <th scope="col">Feature</th>
              <th scope="col">Support</th>
              <th scope="col">Details</th>
              <th scope="col">Evidence</th>
            </tr>
          </thead>
          <tbody>
            {FEATURES.map((feature) => {
              const support = surface.support[feature.id];
              return (
                <tr key={feature.id}>
                  <th scope="row">{feature.label}</th>
                  <td data-head="Support">
                    <StatusLabel support={support} />
                  </td>
                  <td data-head="Details">{support.note}</td>
                  <td data-head="Evidence">
                    <Evidence support={support} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollRegion>
    </section>
  );
}

function surfaceName(id: Surface["id"]) {
  return SURFACES.find((surface) => surface.id === id)?.name ?? id;
}

export default function CompatibilityPage() {
  const reviewed = latestReview(SURFACES);
  return (
    <main id="main-content" className="site-page-grid">
      <JsonLd
        data={[
          getBreadcrumbSchema(
            [
              { name: "Home", url: "/" },
              { name: PAGE.heading, url: PAGE.path },
            ],
            SITE_URL
          ),
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: title,
            description: PAGE.description,
            url: PAGE_URL,
            dateModified: reviewed,
          },
        ]}
      />
      <div className="site-listing">
        <div className="listing-intro">
          <p className="eyebrow">Reference / Compatibility</p>
          <h1 className="display">{PAGE.heading}</h1>
          <p className="listing-description">{PAGE.description}</p>
          <p className="listing-description">
            Last reviewed <time dateTime={reviewed}>{reviewed}</time>. Each
            client has its own review date and is due for review{" "}
            {REVIEW_INTERVAL_DAYS} days after it.
          </p>
        </div>
        <div className="prose compat-body">
          <h2 id="how-to-read">How to read this page</h2>
          <ul>
            {STATUS_DEFINITIONS.map((definition) => (
              <li key={definition.label}>
                <strong>{definition.label}:</strong> {definition.text}
              </li>
            ))}
          </ul>
          <h2 id="features">Features</h2>
          <ul>
            {FEATURES.map((feature) => (
              <li key={feature.id}>
                <strong>{feature.label}:</strong> {feature.description}
              </li>
            ))}
          </ul>
          <h2 id="overview">Overview</h2>
          <Overview />
          <nav aria-labelledby="clients-title">
            <h2 id="clients-title">Clients</h2>
            <ul>
              {SURFACES.map((surface) => (
                <li key={surface.id}>
                  <a href={`#${surfaceAnchor(surface)}`}>{surface.name}</a>
                </li>
              ))}
            </ul>
          </nav>
          {SURFACES.map((surface) => (
            <SurfaceSection key={surface.id} surface={surface} />
          ))}
          <h2 id="verified-runs" className="scroll-mt-24">
            Verified runs
          </h2>
          {VERIFIED_RUNS.map((run) => (
            <div key={run.id}>
              <h3>{run.client}</h3>
              <p>
                Ran on <time dateTime={run.ranOn}>{run.ranOn}</time> against{" "}
                {surfaceName(run.surface)}.
              </p>
              <ul>
                {run.checks.map((check) => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
              <p>{run.observed}</p>
            </div>
          ))}
          <h2 id="not-run-locally">Clients not run locally</h2>
          <ul>
            {INACCESSIBLE_CLIENTS.map((client) => (
              <li key={client.surface}>
                <strong>{surfaceName(client.surface)}:</strong> {client.reason}
              </li>
            ))}
          </ul>
          <h2 id="maintenance">How this page is maintained</h2>
          <ol>
            {MAINTENANCE_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <h2 id="related">Related</h2>
          <ul>
            {RELATED_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.title}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
