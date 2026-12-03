import { routeHandler } from "@/integration/http";
import { tasksRenew } from "@/integration/operations";

export const POST = routeHandler(tasksRenew);
