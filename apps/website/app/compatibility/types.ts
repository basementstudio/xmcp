export type FeatureId =
  | "stdio"
  | "http"
  | "oauth"
  | "headers"
  | "resources"
  | "prompts"
  | "elicitation"
  | "mcpApps"
  | "protocolRevision";

export type SurfaceId =
  | "claude-desktop-local"
  | "claude-connectors"
  | "claude-code"
  | "chatgpt"
  | "codex"
  | "cursor"
  | "vscode";

export type IsoDate = `${number}-${number}-${number}`;

export type Feature = {
  id: FeatureId;
  label: string;
  description: string;
};

export type Source = {
  url: string;
  title: string;
  published: IsoDate | "undated";
  scope: string;
};

export type VerifiedRunId = "claude-code-2-1-348" | "codex-cli-0-177-4";

export type KnownSupport = {
  status: "supported" | "partial" | "unsupported";
  value?: string;
  note: string;
  sources: [Source, ...Source[]];
  verifiedBy?: VerifiedRunId;
};

export type UnknownSupport = {
  status: "unknown";
  note: string;
};

export type Support = KnownSupport | UnknownSupport;

export type SupportStatus = Support["status"];

export type Surface = {
  id: SurfaceId;
  name: string;
  summary: string;
  setup: { url: string; title: string };
  scope: string;
  reviewedOn: IsoDate;
  support: Record<FeatureId, Support>;
};

export type VerifiedRun = {
  id: VerifiedRunId;
  surface: SurfaceId;
  client: string;
  ranOn: IsoDate;
  checks: string[];
  observed: string;
};

export type InaccessibleClient = {
  surface: SurfaceId;
  reason: string;
};
