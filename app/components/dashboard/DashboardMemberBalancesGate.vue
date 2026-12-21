<script setup lang="ts">
import DashboardMemberBalancesProvider from "~/components/dashboard/DashboardMemberBalancesProvider.vue";

const props = defineProps<{
  enabled: boolean;
}>();
</script>

<template>
  <div class="dashboard-member-balances-gate">
    <DashboardMemberBalancesProvider v-if="props.enabled">
      <slot />
    </DashboardMemberBalancesProvider>
    <template v-else>
      <slot />
    </template>
  </div>
</template>

<style scoped>
.dashboard-member-balances-gate {
  display: contents;
}
</style>
