import { routeHandler } from "@/integration/http";
import { sessionPause } from "@/integration/operations";

export const POST = routeHandler(sessionPause);
