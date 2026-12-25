import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  httpAction: (handler: unknown) => handler,
}));

vi.mock("../../convex/betterAuth", () => ({
  authComponent: {
    registerRoutes: vi.fn(),
  },
  createAuth: vi.fn(() => ({})),
}));

const routes: Array<{ path: string; method: string; handler: unknown }> = [];
const router = {
  route: vi.fn((route: { path: string; method: string; handler: unknown }) => {
    routes.push(route);
  }),
};

vi.mock("convex/server", () => ({
  httpRouter: vi.fn(() => router),
}));

describe("convex http route registration", () => {
  beforeEach(async () => {
    routes.length = 0;
    router.route.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("registers Better Auth routes with CORS and the health route", async () => {
    const { authComponent } = await import("../../convex/betterAuth");
    await import("../../convex/http");
    expect(authComponent.registerRoutes).toHaveBeenCalledWith(
      router,
      expect.any(Function),
      { cors: true },
    );
    expect(routes.map((route) => `${route.method} ${route.path}`)).toEqual(["GET /health"]);
    expect(routes.some((route) => route.path.includes("clerk"))).toBe(false);
  });
});
