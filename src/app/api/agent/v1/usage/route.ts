import { routeHandler } from "@/integration/http";
import { usageCreate } from "@/integration/operations";

export const POST = routeHandler(usageCreate);
