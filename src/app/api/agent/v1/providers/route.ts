import { routeHandler } from "@/integration/http";
import { providersList } from "@/integration/operations";

export const GET = routeHandler(providersList);
