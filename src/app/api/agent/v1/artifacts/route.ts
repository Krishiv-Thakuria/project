import { routeHandler } from "@/integration/http";
import { artifactsCreate } from "@/integration/operations";

export const POST = routeHandler(artifactsCreate);
