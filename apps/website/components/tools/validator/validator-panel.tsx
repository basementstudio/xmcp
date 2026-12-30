"use client";

import { useState } from "react";
import Link from "next/link";
import { trackToolAction } from "@/lib/analytics";
import { analyze, type Analysis, type Finding } from "./analyze";
import { fixes, isExternal } from "./fixes";
import {
  checkedSummary,
  headline,
  notChecked,
  shareableReport,
} from "./report";
import { rules, severityLabel, sourceLabel, type Severity } from "./rules";
import { samples } from "./samples";

const secondary =
  "cursor-pointer rounded-lg border border-[var(--site-rule)] px-3 py-2 text-sm hover:bg-[var(--site-well)]";
const primary =
  "cursor-pointer rounded-lg bg-[var(--site-ink)] px-4 py-2.5 font-medium text-[var(--site-ground)] disabled:cursor-default disabled:opacity-40";
const field =
  "w-full rounded-lg border border-[var(--site-rule)] bg-[var(--site-card)] p-3 font-mono text-xs leading-5";
const chip: Record<Severity, string> = {
  error:
    "rounded-md bg-[var(--site-ink)] px-2 py-0.5 font-medium text-[var(--site-ground)]",
  warning:
    "rounded-md border border-[var(--site-ink)] px-2 py-0.5 font-medium text-[var(--site-ink)]",
  info: "rounded-md border border-[var(--site-rule)] px-2 py-0.5 text-[var(--site-text)]",
};

export function ValidatorPanel() {
  const [source, setSource] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);

  function edit(value: string) {
    setSource(value);
    setResult(null);
  }

  function validate() {
    const analysis = analyze(source);
    setResult(analysis);
    if (analysis.recognized) trackToolAction("diagnostics", "validate");
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="mcp-input" className="heading-2">
          MCP output
        </label>
        <div className="flex flex-wrap gap-2" aria-label="Load a sample">
          {samples.map((sample) => (
            <button
              key={sample.id}
              className={secondary}
              onClick={() => edit(sample.source)}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>
      <textarea
        id="mcp-input"
        className={field}
        rows={12}
        spellCheck={false}
        autoComplete="off"
        aria-describedby="mcp-input-help"
        placeholder="Paste a server card, CLI --json output, JSON-RPC messages or curl -i output"
        value={source}
        onChange={(event) => edit(event.target.value)}
      />
      <p id="mcp-input-help" className="text-sm text-[var(--site-text)]">
        Redact hostnames, tokens, session IDs and personal data before pasting.
        Checks run in this tab. Nothing you paste is uploaded or stored.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className={primary}
          disabled={!source.trim()}
          onClick={validate}
        >
          Run checks
        </button>
        {source && (
          <button className={secondary} onClick={() => edit("")}>
            Clear
          </button>
        )}
      </div>
      {result && <Results analysis={result} />}
    </section>
  );
}

function Results({ analysis }: { analysis: Analysis }) {
  const [status, setStatus] = useState("");
  const checked = checkedSummary(analysis);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        shareableReport(analysis, window.location.origin)
      );
      setStatus("Copied the redacted report.");
      trackToolAction("diagnostics", "copy");
    } catch {
      setStatus("Clipboard unavailable. Open the report below and copy it.");
    }
  }

  return (
    <section className="grid grid-cols-1 gap-4 border-t border-[var(--site-rule)] pt-5">
      <div className="grid gap-1" role="status">
        <h2 className="heading-2">{headline(analysis)}</h2>
        <p className="text-sm text-[var(--site-text)]">
          Checked: {checked || "nothing recognized"}. Not checked: {notChecked}
        </p>
      </div>
      {analysis.findings.length > 0 && (
        <ol className="divide-y divide-[var(--site-rule)] border-y border-[var(--site-rule)]">
          {analysis.findings.map((finding, index) => (
            <FindingItem key={index} finding={finding} />
          ))}
        </ol>
      )}
      {analysis.recognized > 0 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button className={secondary} onClick={copy}>
              Copy redacted report
            </button>
            {status && <span role="status">{status}</span>}
          </div>
          <details>
            <summary className="cursor-pointer text-sm">
              Preview the redacted report
            </summary>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5">
              {shareableReport(analysis, window.location.origin)}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}

function FindingItem({ finding }: { finding: Finding }) {
  const rule = rules[finding.rule];
  const fix = "fix" in rule ? fixes[rule.fix] : undefined;
  return (
    <li className="grid min-w-0 gap-2 py-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={chip[rule.severity]}>
          {severityLabel[rule.severity]}
        </span>
        <span className="text-[var(--site-text)]">
          {sourceLabel[rule.source]}
        </span>
        <code className="break-all text-[var(--site-text)]">
          {finding.where}
        </code>
      </div>
      <p className="font-medium">{rule.title}</p>
      {finding.excerpt && (
        <pre className="overflow-auto whitespace-pre-wrap break-all rounded-md bg-[var(--site-well)] px-3 py-2 text-xs leading-5">
          {finding.excerpt}
        </pre>
      )}
      <p>{rule.remedy}</p>
      {fix &&
        (isExternal(fix.href) ? (
          <a
            className="w-fit underline"
            href={fix.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {fix.label} ↗
          </a>
        ) : (
          <Link prefetch={false} className="w-fit underline" href={fix.href}>
            {fix.label}
          </Link>
        ))}
    </li>
  );
}
