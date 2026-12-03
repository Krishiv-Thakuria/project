import { routeHandler } from "@/integration/http";
import { tasksStart } from "@/integration/operations";

export const POST = routeHandler(tasksStart);
