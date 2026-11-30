import { resolve } from "node:path";

export default defineNuxtConfig({
  devtools: { enabled: true },
  devServer: { host: 'localhost', port: 3000 },
  modules: [
    '@clerk/nuxt',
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
    preset: 'cloudflare-module',
  },
  app: {
    head: {
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#4f46e5" },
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
      clerkPublishableKey: process.env.NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
      convexUrl: process.env.NUXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL || "https://marvelous-sparrow-497.convex.cloud",
      authBypass: process.env.NUXT_PUBLIC_AUTH_BYPASS ?? "true",
      authBypassUserId: process.env.NUXT_PUBLIC_AUTH_BYPASS_USER_ID || "dev-user",
      authBypassOrgId: process.env.NUXT_PUBLIC_AUTH_BYPASS_ORG_ID || "dev-org",
    },
    clerkSecretKey: process.env.NUXT_CLERK_SECRET_KEY,
    resendApiKey: process.env.RESEND_API_KEY,
    resendFromEmail: process.env.RESEND_FROM_EMAIL,
    r2AccountId: process.env.R2_ACCOUNT_ID,
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
})
