import { routeHandler } from "@/integration/http";
import { findingsGet } from "@/integration/operations";

export const GET = routeHandler(findingsGet);
