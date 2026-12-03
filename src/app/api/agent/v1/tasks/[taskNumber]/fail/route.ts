import { routeHandler } from "@/integration/http";
import { tasksFail } from "@/integration/operations";

export const POST = routeHandler(tasksFail);
