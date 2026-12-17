// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    files: ['app/components/Modal.vue', 'app/components/Badge.vue', 'app/components/Icon.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    files: ['app/components/Icon.vue'],
    rules: {
      'vue/no-v-html': 'off',
    },
  },
  {
    ignores: ['convex/_generated/**'],
  },
)
