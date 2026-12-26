import { describe, it, expect, vi, beforeEach } from "vitest";

const createAuthClientMock = vi.fn();
const convexClientPlugin = vi.fn(() => ({ plugin: "convex" }));
const crossDomainClientPlugin = vi.fn(() => ({ plugin: "cross-domain" }));
const twoFactorClientPlugin = vi.fn(() => ({ plugin: "two-factor" }));
const usernameClientPlugin = vi.fn(() => ({ plugin: "username" }));

vi.mock("better-auth/vue", () => ({
  createAuthClient: createAuthClientMock,
}));

vi.mock("@convex-dev/better-auth/client/plugins", () => ({
  convexClient: convexClientPlugin,
  crossDomainClient: crossDomainClientPlugin,
}));

vi.mock("better-auth/client/plugins", () => ({
  twoFactorClient: twoFactorClientPlugin,
  usernameClient: usernameClientPlugin,
}));

describe("app auth client factory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createAuthClientMock.mockReturnValue({ mockClient: true });
  });

  it("creates the Better Auth client with the convex site baseURL and plugins", async () => {
    const { createAppAuthClient } = await import("../../app/utils/auth-client");
    const client = createAppAuthClient("https://marvelous-sparrow-497.convex.site");
    expect(client).toEqual({ mockClient: true });
    expect(convexClientPlugin).toHaveBeenCalledTimes(1);
    expect(crossDomainClientPlugin).toHaveBeenCalledTimes(1);
    expect(twoFactorClientPlugin).toHaveBeenCalledTimes(1);
    expect(usernameClientPlugin).toHaveBeenCalledTimes(1);
    expect(createAuthClientMock).toHaveBeenCalledWith({
      baseURL: "https://marvelous-sparrow-497.convex.site",
      plugins: [{ plugin: "convex" }, { plugin: "cross-domain" }, { plugin: "two-factor" }, { plugin: "username" }],
    });
  });

  it("provides the auth client from the Nuxt plugin using runtime config", async () => {
    createAuthClientMock.mockReturnValue({ mockClient: "provided" });
    const globals = globalThis as unknown as {
      defineNuxtPlugin: <T>(fn: T) => T;
      useRuntimeConfig: () => { public: { convexSiteUrl: string } };
    };
    globals.defineNuxtPlugin = <T,>(fn: T) => fn;
    globals.useRuntimeConfig = () => ({
      public: { convexSiteUrl: "https://marvelous-sparrow-497.convex.site" },
    });

    const pluginModule = await import("../../app/plugins/auth-client.client");
    const plugin = pluginModule.default as () => {
      provide: { authClient: unknown };
    };
    const result = plugin();
    expect(createAuthClientMock).toHaveBeenCalledWith({
      baseURL: "https://marvelous-sparrow-497.convex.site",
      plugins: [{ plugin: "convex" }, { plugin: "cross-domain" }, { plugin: "two-factor" }, { plugin: "username" }],
    });
    expect(result.provide.authClient).toEqual({ mockClient: "provided" });
  });
});
