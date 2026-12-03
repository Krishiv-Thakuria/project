import { routeHandler } from "@/integration/http";
import { campaignState } from "@/integration/operations";

export const GET = routeHandler(campaignState);
