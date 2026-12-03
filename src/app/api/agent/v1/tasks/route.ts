import { routeHandler } from "@/integration/http";
import { tasksList, tasksPropose } from "@/integration/operations";

export const GET = routeHandler(tasksList);
export const POST = routeHandler(tasksPropose);
