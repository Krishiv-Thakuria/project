import { routeHandler } from "@/integration/http";
import { contributionQueue } from "@/integration/operations";

export const POST = routeHandler(contributionQueue);
