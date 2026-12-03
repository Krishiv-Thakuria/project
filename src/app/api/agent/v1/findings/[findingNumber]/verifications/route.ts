import { routeHandler } from "@/integration/http";
import { findingsVerify } from "@/integration/operations";

export const POST = routeHandler(findingsVerify);
