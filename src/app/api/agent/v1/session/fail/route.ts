import { routeHandler } from "@/integration/http";
import { sessionFail } from "@/integration/operations";

export const POST = routeHandler(sessionFail);
