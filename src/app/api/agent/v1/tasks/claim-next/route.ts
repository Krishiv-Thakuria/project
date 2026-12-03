import { routeHandler } from "@/integration/http";
import { tasksClaimNext } from "@/integration/operations";

export const POST = routeHandler(tasksClaimNext);
