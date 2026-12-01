// <define:__ROUTES__>
var define_ROUTES_default = {
  version: 1,
  include: [
    "/*"
  ],
  exclude: [
    "/_nuxt/*",
    "/manifest.webmanifest",
    "/offline",
    "/sw.js",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/maskable-192.png",
    "/icons/maskable-512.png"
  ]
};

// ../../../node_modules/wrangler/templates/pages-dev-pipeline.ts
import worker from "C:\\Users\\brett\\Documents\\Projects\\Happy House Bills\\.wrangler\\tmp\\pages-A6ivJ5\\bundledWorker-0.04346233055306947.mjs";
import { isRoutingRuleMatch } from "C:\\Users\\brett\\node_modules\\wrangler\\templates\\pages-dev-util.ts";
export * from "C:\\Users\\brett\\Documents\\Projects\\Happy House Bills\\.wrangler\\tmp\\pages-A6ivJ5\\bundledWorker-0.04346233055306947.mjs";
var routes = define_ROUTES_default;
var pages_dev_pipeline_default = {
  fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    for (const exclude of routes.exclude) {
      if (isRoutingRuleMatch(pathname, exclude)) {
        return env.ASSETS.fetch(request);
      }
    }
    for (const include of routes.include) {
      if (isRoutingRuleMatch(pathname, include)) {
        const workerAsHandler = worker;
        if (workerAsHandler.fetch === void 0) {
          throw new TypeError("Entry point missing `fetch` handler");
        }
        return workerAsHandler.fetch(request, env, context);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
export {
  pages_dev_pipeline_default as default
};
//# sourceMappingURL=plqrsrxj3w.js.map
