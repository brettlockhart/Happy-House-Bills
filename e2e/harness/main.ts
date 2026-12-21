import { createApp, h } from "vue";
import "../../app/assets/css/tokens.css";
import "../../app/assets/css/base.css";
import App from "./App.vue";

const app = createApp(App);
app.component("NuxtLink", {
  props: ["to"],
  setup(props: { to?: string | { path?: string } }, { slots }: { slots: { default?: () => unknown } }) {
    return () => {
      const to = typeof props.to === "string" ? props.to : props.to?.path;
      const isInternal =
        typeof to === "string" &&
        to.startsWith("/") &&
        !to.startsWith("//") &&
        !to.startsWith("/\\");
      return h("a", { href: isInternal ? to : undefined }, slots.default?.());
    };
  },
});
app.mount("#app");
