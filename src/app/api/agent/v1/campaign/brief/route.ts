import { routeHandler } from "@/integration/http";
import { campaignBrief } from "@/integration/operations";

export const GET = routeHandler(campaignBrief);
