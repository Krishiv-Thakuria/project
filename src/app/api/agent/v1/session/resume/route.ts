import { routeHandler } from "@/integration/http";
import { sessionResume } from "@/integration/operations";

export const POST = routeHandler(sessionResume);
