import { PostHog } from "posthog-node";
import { posthogAnalytics } from "@xmcp-dev/posthog";

const posthog = new PostHog(process.env.POSTHOG_API_KEY ?? "", {
  host: process.env.POSTHOG_HOST,
  disabled: !process.env.POSTHOG_API_KEY,
});

const analytics = posthogAnalytics({ client: posthog });

export default analytics.middleware;
export const setup = analytics.setup;
