import type { Metadata } from "next";
import { DocsBody } from "@/components/layout/page";
import { ContentTable } from "@/components/markdown/table";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_URL } from "@/lib/base-url";
import { getBreadcrumbSchema } from "@/lib/structured-data";
import {
  type BenchmarkResult,
  type CellSummary,
  comparedMetricCount,
  CONTAINER_COMMAND,
  DATA_SOURCE_URL,
  description,
  describeMachine,
  formatDate,
  formatSpread,
  frameworkName,
  getBenchmarkResults,
  getReproducedDifferences,
  heading,
  LIMITATIONS,
  loadLabel,
  methodology,
  METRIC_LABELS,
  RAW_DATA_PATH,
  RERUN_COMMAND,
  SOURCE_URL,
  transportName,
  validRunCount,
  warmRows,
} from "./results";

export const dynamic = "force-static";

const title = `${heading} | xmcp`;
export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: `${SITE_URL}/benchmarks`,
    types: { "text/markdown": `${SITE_URL}/benchmarks.md` },
  },
  openGraph: {
    title,
    description,
    url: `${SITE_URL}/benchmarks`,
    type: "website",
  },
  twitter: { title, description, card: "summary_large_image" },
};

function metricCells(cell: CellSummary, values: string[]) {
  if (cell.status !== "ok") {
    return [
      <td key="withheld" colSpan={values.length}>
        Withheld: {cell.validRuns} of {cell.runs} runs valid
      </td>,
    ];
  }
  return values.map((value, index) => <td key={index}>{value}</td>);
}

function ColdTable({ result }: { result: BenchmarkResult }) {
  return (
    <ContentTable>
      <caption className="sr-only">
        Startup to readiness, idle memory and tools/list latency per framework,
        transport, protocol revision and tool count
      </caption>
      <thead>
        <tr>
          <th scope="col">Transport</th>
          <th scope="col">Protocol</th>
          <th scope="col">Tools</th>
          <th scope="col">Framework</th>
          <th scope="col">Valid runs</th>
          <th scope="col">{METRIC_LABELS.readyMs}</th>
          <th scope="col">{METRIC_LABELS.idleRssKb}</th>
          <th scope="col">{METRIC_LABELS.toolsListP50Ms}</th>
        </tr>
      </thead>
      <tbody>
        {result.summary.cells.map((cell) => (
          <tr
            key={`${cell.transport}-${cell.protocol}-${cell.toolCount}-${cell.framework}`}
          >
            <td>{transportName(cell.transport)}</td>
            <td className="whitespace-nowrap">{cell.protocol}</td>
            <td>{cell.toolCount}</td>
            <td>{frameworkName(result, cell.framework)}</td>
            <td>
              {cell.validRuns} of {cell.runs}
            </td>
            {metricCells(cell, [
              formatSpread(cell.cold.readyMs, "ms"),
              formatSpread(cell.cold.idleRssKb, "kb"),
              formatSpread(cell.toolsListP50Ms, "ms"),
            ])}
          </tr>
        ))}
      </tbody>
    </ContentTable>
  );
}

function WarmTable({
  result,
  transport,
}: {
  result: BenchmarkResult;
  transport: string;
}) {
  return (
    <ContentTable>
      <caption className="sr-only">
        {transportName(transport)} tool call latency, throughput, memory and CPU
        per protocol revision, tool count, concurrency and framework
      </caption>
      <thead>
        <tr>
          <th scope="col">Protocol</th>
          <th scope="col">Tools</th>
          <th scope="col">In-flight calls</th>
          <th scope="col">Framework</th>
          <th scope="col">Valid runs</th>
          <th scope="col">{METRIC_LABELS.latencyP50Ms}</th>
          <th scope="col">{METRIC_LABELS.latencyP99Ms}</th>
          <th scope="col">{METRIC_LABELS.throughputRps}</th>
          <th scope="col">{METRIC_LABELS.peakRssKb}</th>
          <th scope="col">{METRIC_LABELS.serverCpuMsPerRequest}</th>
        </tr>
      </thead>
      <tbody>
        {warmRows(result, transport).map(({ cell, phase }) => (
          <tr
            key={`${cell.protocol}-${cell.toolCount}-${phase.concurrency}-${cell.framework}`}
          >
            <td className="whitespace-nowrap">{cell.protocol}</td>
            <td>{cell.toolCount}</td>
            <td>{phase.concurrency}</td>
            <td>{frameworkName(result, cell.framework)}</td>
            <td>
              {cell.validRuns} of {cell.runs}
            </td>
            {metricCells(cell, [
              formatSpread(phase.latencyP50Ms, "ms"),
              formatSpread(phase.latencyP99Ms, "ms"),
              formatSpread(phase.throughputRps, "rps"),
              formatSpread(phase.peakRssKb, "kb"),
              formatSpread(phase.serverCpuMsPerRequest, "ms"),
            ])}
          </tr>
        ))}
      </tbody>
    </ContentTable>
  );
}

function EnvironmentSection({ result }: { result: BenchmarkResult }) {
  const rejected = result.runs.length - validRunCount(result);
  return (
    <section aria-labelledby={`environment-${result.id}`}>
      <h2 id={`environment-${result.id}`}>
        {result.label} · {formatDate(result.startedAt)}
      </h2>
      <p>
        {describeMachine(result)}. {result.runs.length} runs over{" "}
        {result.profile.rounds} rounds, {validRunCount(result)} valid
        {rejected ? `, ${rejected} rejected` : ""}. Each warm row measured{" "}
        {result.profile.measuredRequests} calls per run. Command:{" "}
        <code>{result.command}</code>. Raw data:{" "}
        <a href={`${DATA_SOURCE_URL}/${result.id}.json`}>{result.id}.json</a>.
      </p>
      <h3>Startup and tool registration</h3>
      <p>
        Median across valid runs, with the minimum and maximum in parentheses.
      </p>
      <ColdTable result={result} />
      {result.profile.transports.map((transport) => (
        <div key={transport}>
          <h3>Warm tool calls over {transportName(transport)}</h3>
          <WarmTable result={result} transport={transport} />
        </div>
      ))}
    </section>
  );
}

function ReproductionSection({ results }: { results: BenchmarkResult[] }) {
  const differences = getReproducedDifferences(results);
  if (results.length < 2) {
    return (
      <section>
        <h2>Reproduction</h2>
        <p>
          Only one environment has published results so far. Comparisons between
          frameworks are withheld until a second environment reproduces them.
        </p>
      </section>
    );
  }
  return (
    <section>
      <h2>Reproduced differences</h2>
      <p>
        Of {comparedMetricCount(results)} compared measurements,{" "}
        {differences.length} differ between the frameworks in every environment,
        in the same direction, with no overlap between the run ranges. A ratio
        below 1 means xmcp measured a lower value than the official SDK. Lower
        is better for every metric except throughput. All other measurements
        fall within run-to-run variation in at least one environment.
      </p>
      {differences.length > 0 && (
        <ContentTable>
          <caption className="sr-only">
            Measurements that differ beyond run-to-run spread in every
            environment, as xmcp divided by official SDK
          </caption>
          <thead>
            <tr>
              <th scope="col">Measurement</th>
              <th scope="col">Transport</th>
              <th scope="col">Protocol</th>
              <th scope="col">Tools</th>
              <th scope="col">Load</th>
              {results.map((result) => (
                <th key={result.id} scope="col">
                  xmcp ÷ SDK, {result.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {differences.map((difference) => (
              <tr key={difference.key}>
                <td>{METRIC_LABELS[difference.metric]}</td>
                <td>{transportName(difference.transport)}</td>
                <td className="whitespace-nowrap">{difference.protocol}</td>
                <td>{difference.toolCount}</td>
                <td>{loadLabel(difference)}</td>
                {difference.ratios.map((entry) => (
                  <td key={entry.id}>{entry.ratio.toFixed(2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </ContentTable>
      )}
    </section>
  );
}

export default function BenchmarksPage() {
  const results = getBenchmarkResults();
  const [latest] = results;
  return (
    <main id="main-content" className="site-page-grid">
      <JsonLd
        data={[
          getBreadcrumbSchema(
            [
              { name: "Home", url: "/" },
              { name: "Benchmarks", url: "/benchmarks" },
            ],
            SITE_URL
          ),
          ...(latest
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "Dataset",
                  name: heading,
                  description,
                  url: `${SITE_URL}/benchmarks`,
                  dateModified: latest.finishedAt,
                  creator: { "@type": "Organization", name: "xmcp" },
                  variableMeasured: Object.values(METRIC_LABELS),
                  distribution: {
                    "@type": "DataDownload",
                    encodingFormat: "application/json",
                    contentUrl: `${SITE_URL}${RAW_DATA_PATH}`,
                  },
                },
              ]
            : []),
        ]}
      />
      <article className="site-article-content">
        <header className="flex flex-col gap-4">
          <h1 className="display font-medium text-white">{heading}</h1>
          <p>
            Startup, tool registration, latency, throughput and memory for xmcp
            and the official MCP TypeScript SDK, measured with the same tools,
            protocol revisions and client. Every number on this page is read
            from published raw data.
          </p>
        </header>
        <DocsBody className="w-full">
          <section>
            <h2>Run it yourself</h2>
            <p>
              From a clone of the repository, with the Node.js version in{" "}
              <code>.nvmrc</code>:
            </p>
            <pre>
              <code>{RERUN_COMMAND}</code>
            </pre>
            <p>
              To repeat it in a Linux container with Docker, run{" "}
              <code>{CONTAINER_COMMAND}</code>. Results land in{" "}
              <code>benchmarks/results/</code>. The harness, pinned lockfile and
              server code are in <a href={SOURCE_URL}>benchmarks/</a>; the data
              behind this page is at <a href={RAW_DATA_PATH}>{RAW_DATA_PATH}</a>
              .
            </p>
          </section>
          {latest ? (
            <>
              <section>
                <h2>Inputs</h2>
                <ul>
                  {Object.entries(latest.environment.packages).map(
                    ([name, version]) => (
                      <li key={name}>
                        <code>
                          {name}@{version}
                        </code>
                      </li>
                    )
                  )}
                </ul>
                <p>
                  Last measured on {formatDate(latest.startedAt)} in{" "}
                  {results.length}{" "}
                  {results.length === 1 ? "environment" : "environments"}.
                </p>
              </section>
              <ReproductionSection results={results} />
              {results.map((result) => (
                <EnvironmentSection key={result.id} result={result} />
              ))}
              <section>
                <h2>Methodology</h2>
                <ul>
                  {methodology(latest).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <section>
              <h2>Results</h2>
              <p>No benchmark runs have been published yet.</p>
            </section>
          )}
          <section>
            <h2>Tradeoffs and limitations</h2>
            <ul>
              {LIMITATIONS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </DocsBody>
      </article>
    </main>
  );
}
