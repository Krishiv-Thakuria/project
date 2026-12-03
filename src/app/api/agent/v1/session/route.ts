import { routeHandler } from "@/integration/http";
import { sessionGet } from "@/integration/operations";

export const GET = routeHandler(sessionGet);
