"use client";

import { toast } from "@/lib/hooks/use-toast";
import { ActionCard } from "@/components/action-card";
import { ActionCardGrid } from "@/components/action-card-grid";
import {
  CONNECTION_OPTIONS,
  type McpConnectProps,
  type ConnectionOption,
} from "@/lib/mcp-clients";

export function McpConnect({
  serverName = "xmcp-docs",
  serverUrl,
}: McpConnectProps) {
  const identifier = serverName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${label} config copied to clipboard` });
    } catch {
      toast({ title: "Failed to copy" });
    }
  };

  const handleClick = (option: ConnectionOption) => {
    if (option.type === "link" && option.getLink) {
      window.open(option.getLink(identifier, serverUrl), "_blank");
    } else if (option.getSnippet) {
      copyToClipboard(option.getSnippet(identifier, serverUrl), option.label);
    }
  };

  return (
    <ActionCardGrid>
      {CONNECTION_OPTIONS.map((option) => (
        <ActionCard
          key={option.label}
          label={option.label}
          icon={option.icon}
          onClick={() => handleClick(option)}
        />
      ))}
    </ActionCardGrid>
  );
}
