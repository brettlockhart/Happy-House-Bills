import { defineNuxtPlugin } from "#app";
import { clerkPlugin } from "@clerk/vue";

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.use(clerkPlugin as never, {
    publishableKey: "pk_test_dGFsZW50ZWQtbmV3dC01NjM4LmNsZXJrLmFjY291bnRzLmRldiQ",
  } as never);
});