"use client";

import type { ReactNode } from "react";
import { trackGitHubClick, type GitHubPlacement } from "@/lib/analytics";

export function GitHubLink({
  placement,
  slug,
  href = "https://github.com/basementstudio/xmcp",
  className,
  children,
  onClick,
}: {
  placement: GitHubPlacement;
  slug?: string;
  href?: string;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => {
        trackGitHubClick(placement, slug);
        onClick?.();
      }}
    >
      {children}
    </a>
  );
}
