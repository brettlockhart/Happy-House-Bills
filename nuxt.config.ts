import { resolve } from "node:path";

const isProduction = process.env["NODE_ENV"] === "production";

export default defineNuxtConfig({
  devtools: { enabled: !isProduction },
  devServer: { host: 'localhost', port: 3000 },
  modules: [
    '@nuxt/eslint',
  ],
  css: [
    "~/assets/css/tokens.css",
    "~/assets/css/base.css",
  ],
  vite: {
    resolve: {
      alias: {
        "~/convex": resolve(process.cwd(), "convex"),
      },
    },
  },
  nitro: {
    preset: 'cloudflare-pages',
  },
  ssr: false,
  app: {
    head: {
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#F97316" },
        { name: "color-scheme", content: "light dark" },
      ],
      link: [
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/icons/icon-192.png" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" },
      ],
      script: [
        {
          innerHTML: "(function(){try{var t=localStorage.getItem('hhb-theme');if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');}else{document.documentElement.setAttribute('data-theme','light');}}catch(e){}})();",
          type: "text/javascript",
        },
      ],
    },
  },
  runtimeConfig: {
    public: {
      convexUrl: process.env.NUXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL || "",
      convexSiteUrl:
        process.env.NUXT_PUBLIC_CONVEX_SITE_URL ||
        process.env.CONVEX_SITE_URL ||
        (process.env.NUXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL || "").replace(
          ".convex.cloud",
          ".convex.site",
        ),
      authBypass: isProduction ? "false" : process.env.NUXT_PUBLIC_AUTH_BYPASS || "false",
      authBypassUserId: isProduction ? "" : process.env.NUXT_PUBLIC_AUTH_BYPASS_USER_ID || "dev-user",
      authBypassOrgId: isProduction ? "" : process.env.NUXT_PUBLIC_AUTH_BYPASS_ORG_ID || "dev-org",
      stripeProPriceId: process.env.NUXT_PUBLIC_STRIPE_PRO_PRICE_ID || "",
    },
  },
})
