import { getAuth } from "@/auth/auth";

/**
 * Better Auth's HTTP endpoints. Sign-in and sign-up forms use server actions;
 * this route serves OAuth callbacks and the library's own client endpoints.
 */
export async function GET(request: Request): Promise<Response> {
  return getAuth().handler(request);
}

export async function POST(request: Request): Promise<Response> {
  return getAuth().handler(request);
}
