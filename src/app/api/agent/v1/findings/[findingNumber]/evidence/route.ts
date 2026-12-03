import { routeHandler } from "@/integration/http";
import { findingsAddEvidence } from "@/integration/operations";

export const POST = routeHandler(findingsAddEvidence);
