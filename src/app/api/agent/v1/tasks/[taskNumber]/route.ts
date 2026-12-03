import { routeHandler } from "@/integration/http";
import { tasksGet } from "@/integration/operations";

export const GET = routeHandler(tasksGet);
