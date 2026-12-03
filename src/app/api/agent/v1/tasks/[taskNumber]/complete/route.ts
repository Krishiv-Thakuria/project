import { routeHandler } from "@/integration/http";
import { tasksComplete } from "@/integration/operations";

export const POST = routeHandler(tasksComplete);
