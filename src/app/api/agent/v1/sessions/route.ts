import { routeHandler } from "@/integration/http";
import { sessionsCreate } from "@/integration/operations";

export const POST = routeHandler(sessionsCreate);
