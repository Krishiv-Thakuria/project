import { routeHandler } from "@/integration/http";
import { sessionComplete } from "@/integration/operations";

export const POST = routeHandler(sessionComplete);
