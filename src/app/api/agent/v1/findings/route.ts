import { routeHandler } from "@/integration/http";
import { findingsList, findingsCreate } from "@/integration/operations";

export const GET = routeHandler(findingsList);
export const POST = routeHandler(findingsCreate);
