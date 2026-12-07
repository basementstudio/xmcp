import { registerOTel } from "@vercel/otel";

registerOTel({ serviceName: "xmcp-vercel-observability" });
