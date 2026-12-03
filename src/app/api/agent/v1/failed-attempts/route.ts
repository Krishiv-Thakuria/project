import { routeHandler } from "@/integration/http";
import { failedAttemptsCreate } from "@/integration/operations";

export const POST = routeHandler(failedAttemptsCreate);
