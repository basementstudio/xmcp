export const maxBytes = 1024 * 1024;

export interface HttpHead {
  status: number;
  headers: Map<string, string>;
}

export interface JsonDocument {
  value: unknown;
  line: number;
}

export interface ParsedInput {
  heads: HttpHead[];
  documents: JsonDocument[];
  strayLines: number[];
  sse: boolean;
  html: boolean;
  syntax?: { line: number; message: string };
  unterminatedLine?: number;
}

const statusLine = /^HTTP\/[\d.]+\s+(\d{3})/;
const sseField = /^(event|data|id|retry):/;

function newlines(text: string) {
  return text.split("\n").length - 1;
}

function lineIndex(text: string) {
  const starts = [0];
  for (let i = 0; i < text.length; i++)
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (offset: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}

function readHeads(text: string) {
  const heads: HttpHead[] = [];
  let rest = text;
  while (statusLine.test(rest)) {
    const end = rest.indexOf("\n\n");
    const [first, ...fields] = (end === -1 ? rest : rest.slice(0, end)).split(
      "\n"
    );
    const headers = new Map<string, string>();
    for (const field of fields) {
      const colon = field.indexOf(":");
      if (colon > 0)
        headers.set(
          field.slice(0, colon).trim().toLowerCase(),
          field.slice(colon + 1).trim()
        );
    }
    heads.push({ status: Number(statusLine.exec(first)?.[1]), headers });
    rest = end === -1 ? "" : rest.slice(end + 2);
  }
  return {
    heads,
    body: rest,
    skippedLines: newlines(text.slice(0, text.length - rest.length)),
  };
}

function syntaxLine(error: unknown, candidate: string) {
  const text = error instanceof Error ? error.message : "";
  const line = /line (\d+)/.exec(text);
  if (line) return Number(line[1]) - 1;
  const position = /position (\d+)/.exec(text);
  return position ? lineIndex(candidate)(Number(position[1])) - 1 : 0;
}

function closingIndex(text: string, start: number) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === "\\") i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function readJson(body: string, result: ParsedInput, firstLine: number) {
  const lineOf = lineIndex(body);
  const at = (offset: number) => lineOf(offset) + firstLine;
  let position = 0;
  while (position < body.length) {
    const newline = body.indexOf("\n", position);
    const lineEnd = newline === -1 ? body.length : newline;
    while (position < lineEnd && /[\s,]/.test(body[position])) position++;
    if (position >= lineEnd) {
      position = lineEnd + 1;
      continue;
    }
    const char = body[position];
    if (char !== "{" && char !== "[") {
      result.strayLines.push(at(position));
      position = lineEnd + 1;
      continue;
    }
    const end = closingIndex(body, position);
    if (end === -1) {
      result.unterminatedLine = at(position);
      return;
    }
    const candidate = body.slice(position, end + 1);
    try {
      result.documents.push({
        value: JSON.parse(candidate),
        line: at(position),
      });
      position = end + 1;
    } catch (error) {
      if (!candidate.includes("\n")) {
        result.strayLines.push(at(position));
        position = lineEnd + 1;
        continue;
      }
      result.syntax ??= {
        line: at(position) + syntaxLine(error, candidate),
        message: error instanceof Error ? error.message : "Invalid JSON",
      };
      position = end + 1;
    }
  }
}

function readSse(body: string, result: ParsedInput, firstLine: number) {
  let data: string[] = [];
  let start = 0;
  const flush = () => {
    if (!data.length) return;
    const payload = data.join("\n");
    data = [];
    try {
      result.documents.push({ value: JSON.parse(payload), line: start });
    } catch (error) {
      result.syntax ??= {
        line: start,
        message: error instanceof Error ? error.message : "Invalid JSON",
      };
    }
  };
  body.split("\n").forEach((line, index) => {
    const number = index + firstLine + 1;
    if (line.startsWith("data:")) {
      if (!data.length) start = number;
      data.push(line.slice(5).replace(/^ /, ""));
    } else if (!line.trim()) flush();
    else if (!sseField.test(line) && !line.startsWith(":"))
      result.strayLines.push(number);
  });
  flush();
}

export function parseInput(raw: string): ParsedInput {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const text = normalized.trimStart();
  const { heads, body, skippedLines } = readHeads(text);
  const firstLine =
    newlines(normalized.slice(0, normalized.length - text.length)) +
    skippedLines;
  const result: ParsedInput = {
    heads,
    documents: [],
    strayLines: [],
    sse: false,
    html: false,
  };
  if (body.trimStart().startsWith("<")) {
    result.html = true;
    return result;
  }
  const firstContent = body.split("\n").find((line) => line.trim()) ?? "";
  const contentType = heads.at(-1)?.headers.get("content-type") ?? "";
  result.sse =
    contentType.includes("text/event-stream") || sseField.test(firstContent);
  if (result.sse) readSse(body, result, firstLine);
  else readJson(body, result, firstLine);
  return result;
}
