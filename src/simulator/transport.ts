import { API_BASE_PATH, type Operation, routeHandler } from "@/integration/http";
import { OPERATIONS } from "@/integration/operations";

/**
 * How the simulator reaches the agent API. Both transports speak the same
 * HTTP contract: the in-process one hands a real `Request` to the same route
 * handler function the server mounts, so it exercises authentication,
 * validation, idempotency and error handling exactly as the network path does.
 */
export type ApiRequest = {
  method: "GET" | "POST";
  /** Path below the API base, e.g. `/tasks/3/claim`. */
  path: string;
  token?: string;
  body?: unknown;
  idempotencyKey?: string;
};

export type ApiResponse = { status: number; body: unknown; headers: Headers };
export type Transport = (request: ApiRequest) => Promise<ApiResponse>;

function buildRequest(baseUrl: string, request: ApiRequest): Request {
  const headers = new Headers({ accept: "application/json" });
  if (request.token) headers.set("authorization", `Bearer ${request.token}`);
  if (request.idempotencyKey) headers.set("idempotency-key", request.idempotencyKey);
  let body: string | undefined;
  if (request.method === "POST") {
    headers.set("content-type", "application/json");
    body = JSON.stringify(request.body ?? {});
  }
  return new Request(`${baseUrl}${API_BASE_PATH}${request.path}`, { method: request.method, headers, body });
}

async function readResponse(response: Response): Promise<ApiResponse> {
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, headers: response.headers };
}

/** Talk to a running server over HTTP. */
export function httpTransport(baseUrl: string): Transport {
  const origin = baseUrl.replace(/\/+$/, "");
  return async (request) => readResponse(await fetch(buildRequest(origin, request)));
}

type CompiledRoute = { operation: Operation; pattern: RegExp; names: string[] };

function compile(operation: Operation): CompiledRoute {
  const names: string[] = [];
  const source = operation.path.replace(/\{(\w+)\}/g, (_match, name: string) => {
    names.push(name);
    return "([^/]+)";
  });
  return { operation, pattern: new RegExp(`^${source}$`), names };
}

/** Call the route handlers directly, without a network hop. */
export function inProcessTransport(): Transport {
  // Literal paths before parameterised ones, as a file-system router would.
  const routes = OPERATIONS.map(compile).sort((a, b) => a.names.length - b.names.length);
  return async (request) => {
    const [pathname = ""] = request.path.split("?");
    for (const route of routes) {
      if (route.operation.method !== request.method) continue;
      const match = route.pattern.exec(pathname);
      if (!match) continue;
      const params = Object.fromEntries(route.names.map((name, index) => [name, match[index + 1]!]));
      const handler = routeHandler(route.operation);
      return readResponse(
        await handler(buildRequest("http://in-process.invalid", request), { params: Promise.resolve(params) }),
      );
    }
    return {
      status: 404,
      body: { error: { code: "not_found", message: `No operation for ${request.method} ${pathname}` } },
      headers: new Headers(),
    };
  };
}
