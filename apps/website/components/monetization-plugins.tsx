import { ActionCard } from "@/components/action-card";
import { ActionCardGrid } from "@/components/action-card-grid";
import { MONETIZATION_PLUGINS } from "@/lib/integration-links";

export function MonetizationPlugins() {
  return (
    <ActionCardGrid className="lg:grid-cols-2">
      {MONETIZATION_PLUGINS.map((plugin) => (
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
