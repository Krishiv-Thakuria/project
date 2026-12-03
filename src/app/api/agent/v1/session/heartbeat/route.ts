import { routeHandler } from "@/integration/http";
import { sessionHeartbeat } from "@/integration/operations";

export const POST = routeHandler(sessionHeartbeat);
