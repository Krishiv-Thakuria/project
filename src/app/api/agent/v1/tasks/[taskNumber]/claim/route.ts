import { routeHandler } from "@/integration/http";
import { tasksClaim } from "@/integration/operations";

export const POST = routeHandler(tasksClaim);
