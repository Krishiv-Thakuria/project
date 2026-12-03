import { routeHandler } from "@/integration/http";
import { sessionCancel } from "@/integration/operations";

export const POST = routeHandler(sessionCancel);
