import { buildOpenApiDocument } from "@/integration/openapi";

/** The machine-readable contract for the agent integration API. */
export async function GET(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  return Response.json(buildOpenApiDocument(origin), {
    headers: { "cache-control": "public, max-age=300" },
  });
}
