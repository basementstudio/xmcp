import { ActionCard } from "@/components/action-card";
import { ActionCardGrid } from "@/components/action-card-grid";
import { OAUTH_PLUGINS } from "@/lib/integration-links";

export function OAuthPlugins() {
  return (
    <ActionCardGrid>
      {OAUTH_PLUGINS.map((plugin) => (
        <ActionCard
          key={plugin.label}
          label={plugin.label}
          icon={plugin.icon}
          href={plugin.href}
        />
      ))}
    </ActionCardGrid>
  );
}
