import { routeHandler } from "@/integration/http";
import { tasksRelease } from "@/integration/operations";

export const POST = routeHandler(tasksRelease);
