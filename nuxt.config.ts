import { resolve } from "node:path";

export default defineNuxtConfig({
  devtools: { enabled: true },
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
        { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" },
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
      clerkPublishableKey: "pk_test_dGFsZW50ZWQtbmV3dC01NjM4LmNsZXJrLmFjY291bnRzLmRldiQ",
      convexUrl: process.env.NUXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL || "https://marvelous-sparrow-497.convex.cloud",
      authBypass: "false",
      authBypassUserId: "dev-user",
      authBypassOrgId: "dev-org",
      stripeProPriceId: process.env.NUXT_PUBLIC_STRIPE_PRO_PRICE_ID || "price_pro_monthly",
    },
    clerkSecretKey: process.env.NUXT_CLERK_SECRET_KEY || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    resendFromEmail: process.env.RESEND_FROM_EMAIL || "",
    r2AccountId: process.env.R2_ACCOUNT_ID || "",
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
})
