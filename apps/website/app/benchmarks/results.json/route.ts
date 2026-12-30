import { getBenchmarkResults } from "../results";

export const dynamic = "force-static";

export function GET() {
  return Response.json(getBenchmarkResults(), {
    headers: { "X-Content-Type-Options": "nosniff" },
  });
}
