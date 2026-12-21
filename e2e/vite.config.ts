import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

const harnessDir = fileURLToPath(new URL("./harness", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url)).replace(/\\/g, "/");
const appDir = `${repoRoot}/app`;
const composablesStub = resolve(harnessDir, "stubs/composables.ts");
const dashboardDataStub = resolve(harnessDir, "stubs/dashboardWidgetData.ts");
const formattingStub = resolve(harnessDir, "stubs/formatting.ts");
const convexVueStub = resolve(harnessDir, "stubs/convexVue.ts");

export default defineConfig({
  root: harnessDir,
  plugins: [vue()],
  resolve: {
    alias: [
      { find: "~/utils/formatting", replacement: formattingStub },
      { find: "~/composables/useDashboardWidgetData", replacement: dashboardDataStub },
      { find: "~/composables/useExpenses", replacement: composablesStub },
      { find: "~/composables/useGoals", replacement: composablesStub },
      { find: "~/composables/useSettlements", replacement: composablesStub },
      { find: "~/composables/useRecurring", replacement: composablesStub },
      { find: "~/composables/useExpenseDialog", replacement: composablesStub },
      { find: "~/composables/useAuth", replacement: composablesStub },
      { find: "~/composables/useMemberBalances", replacement: composablesStub },
      { find: "convex-vue", replacement: convexVueStub },
      { find: /^~~\//, replacement: `${repoRoot}/` },
      { find: /^~\//, replacement: `${appDir}/` },
    ],
  },
  server: {
    host: "127.0.0.1",
    port: 4174,
    strictPort: true,
    fs: {
      allow: [harnessDir, appDir, `${repoRoot}/convex`, `${repoRoot}/node_modules`],
      deny: [".env", ".env.*", "*.local", "*.{crt,pem}", "**/.git/**"],
    },
  },
});
