import { routeHandler } from "@/integration/http";
import { summariesCreate } from "@/integration/operations";

export const POST = routeHandler(summariesCreate);
