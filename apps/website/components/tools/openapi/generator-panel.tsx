"use client";

import { useRef, useState } from "react";
import { track } from "@vercel/analytics";
import sample from "../../../../../examples/openapi-import/openapi.json";
import { generate, maxBytes, message, parseSpec, sizeError } from "./generator";
import { projectArchive } from "./project";

const example = JSON.stringify(sample, null, 2);
const tool = "openapi-to-mcp";
const secondary =
  "cursor-pointer rounded-lg border border-[var(--site-rule)] px-3 py-2 text-sm hover:bg-[var(--site-well)]";
const primary =
  "cursor-pointer rounded-lg bg-[var(--site-ink)] px-4 py-2.5 font-medium text-[var(--site-ground)] disabled:cursor-default disabled:opacity-40";
const field =
  "w-full rounded-lg border border-[var(--site-rule)] bg-[var(--site-card)] p-3 font-mono text-xs leading-5";

type Choices = Map<string, { label: string; checked: boolean }>;

function readSpec(source: string, previous: Choices = new Map()) {
  try {
    const spec = parseSpec(source);
    const choices: Choices = new Map();
    for (const { id, label, method } of spec.candidates) {
      const prior = previous.get(id);
      const checked = prior?.label === label ? prior.checked : method === "get";
      choices.set(id, { label, checked });
    }
    return { spec, choices, error: "" };
  } catch (error) {
    return { spec: null, choices: previous, error: message(error) };
  }
}

export function GeneratorPanel() {
  const [source, setSource] = useState(example);
  const [input, setInput] = useState(() => readSpec(example));
  const [authEnv, setAuthEnv] = useState("PET_API_AUTH");
  const [files, setFiles] = useState<ReturnType<typeof generate>>([]);
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const { spec, choices } = input;
  const selected = Array.from(choices)
    .filter(([, choice]) => choice.checked)
    .map(([id]) => id);

  function reset() {
    setFiles([]);
    setError("");
  }

  function edit(value: string) {
    reset();
    setSource(value.length > maxBytes ? "" : value);
    setInput(readSpec(value, value.trim() ? choices : undefined));
  }

  function replaceSpec(value: string, failure?: string) {
    reset();
    setAuthEnv("");
    setSource(value);
    setInput(
      failure
        ? { spec: null, choices: new Map(), error: failure }
        : readSpec(value)
    );
  }

  async function loadFile(file: File) {
    if (file.size > maxBytes) return replaceSpec("", sizeError);
    try {
      replaceSpec(await file.text());
    } catch {
      replaceSpec("", "Could not read that file. Paste its JSON instead.");
    }
  }

  function build() {
    if (!spec || !selected.length) return;
    try {
      setFiles(generate(spec, selected, authEnv));
      setError("");
      track("tool_action", { tool, action: "generate" });
    } catch (error) {
      setError(message(error));
    }
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="spec" className="heading-2">
          OpenAPI JSON
        </label>
        <div className="flex gap-2">
          <button
            className={secondary}
            onClick={() => {
              replaceSpec(example);
              setAuthEnv("PET_API_AUTH");
            }}
          >
            Load sample
          </button>
          <input
            hidden
            ref={upload}
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void loadFile(file);
            }}
          />
          <button className={secondary} onClick={() => upload.current?.click()}>
            Open file
          </button>
        </div>
      </div>
      <textarea
        id="spec"
        className={field}
        rows={9}
        spellCheck={false}
        autoComplete="off"
        placeholder="Paste OpenAPI 3.0 or 3.1 JSON"
        value={source}
        onChange={(event) => edit(event.target.value)}
      />
      {input.error && (
        <p role="alert" className="wrap-anywhere">
          {input.error}
        </p>
      )}
      {spec && (
        <>
          <fieldset className="min-w-0">
            <legend className="heading-2 mb-2">
              Operations · {selected.length} of {spec.candidates.length}{" "}
              selected
            </legend>
            <div className="max-h-72 overflow-auto divide-y divide-[var(--site-rule)] border-y border-[var(--site-rule)]">
              {spec.candidates.map(({ op, method, path, id, label }) => (
                <label
                  key={id}
                  className="flex cursor-pointer items-center gap-3 py-3 font-mono text-xs"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-[var(--site-ink)]"
                    checked={choices.get(id)?.checked}
                    onChange={(event) => {
                      reset();
                      setInput({
                        ...input,
                        choices: new Map(choices).set(id, {
                          label,
                          checked: event.target.checked,
                        }),
                      });
                    }}
                  />
                  <span className="font-semibold text-[var(--site-code-accent)]">
                    {method.toUpperCase()}
                  </span>
                  <span className="break-all">{path}</span>
                  <span className="ml-auto break-all text-[var(--site-text)]">
                    {op.operationId === undefined ? "No ID" : id}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-2">
            Authorization environment variable
            <input
              className={field}
              autoComplete="off"
              spellCheck={false}
              placeholder="API_AUTH"
              value={authEnv}
              onChange={(event) => {
                reset();
                setAuthEnv(event.target.value);
              }}
            />
            <span className="text-sm text-[var(--site-text)]">
              Optional for public APIs. Enter only a variable name. Keep
              credentials out of this page.
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className={primary}
              disabled={!selected.length}
              onClick={build}
            >
              Generate tools
            </button>
            {!selected.length && (
              <span role="status">Select at least one operation.</span>
            )}
          </div>
          {error && (
            <p role="alert" className="wrap-anywhere">
              {error} Check the selected operations or edit the JSON.
            </p>
          )}
          {files.length > 0 && <Preview files={files} />}
        </>
      )}
    </section>
  );
}

function Preview({ files }: { files: ReturnType<typeof generate> }) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("");
  const file = files[index];

  async function copy() {
    try {
      await navigator.clipboard.writeText(file.content);
      setStatus("Copied " + file.path);
      track("tool_action", { tool, action: "copy" });
    } catch {
      setStatus("Clipboard unavailable. Select the preview and copy manually.");
    }
  }

  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(projectArchive(files));
    link.download = "openapi-mcp.tar";
    link.click();
    requestAnimationFrame(() => URL.revokeObjectURL(link.href));
    track("tool_action", { tool, action: "download" });
  }

  return (
    <section className="grid grid-cols-1 gap-3">
      <h2 className="heading-2" role="status">
        Project ready · {files.length} files
      </h2>
      <div className="flex gap-2">
        <select
          aria-label="Preview file"
          className={field + " min-w-0"}
          value={index}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            setStatus("");
          }}
        >
          {files.map(({ path }, i) => (
            <option key={path} value={i}>
              {path}
            </option>
          ))}
        </select>
        <button className={secondary} onClick={copy}>
          Copy
        </button>
      </div>
      <pre
        tabIndex={0}
        className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[var(--site-well)] p-4 text-xs leading-5"
      >
        <code>{file.content}</code>
      </pre>
      {status && (
        <p role="status" className="break-all">
          {status}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button className={primary} onClick={download}>
          Download project (.tar)
        </button>
        <a
          className="underline"
          href="https://github.com/basementstudio/xmcp"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("github_click", { placement: tool })}
        >
          View xmcp on GitHub ↗
        </a>
      </div>
    </section>
  );
}
