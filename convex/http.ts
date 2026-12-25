import { httpRouter } from "convex/server";
import { healthCheck } from "./health";
import { authComponent, createAuth } from "./betterAuth";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth, { cors: true });

http.route({
  path: "/health",
  method: "GET",
  handler: healthCheck,
});

export default http;
export { healthCheck };
