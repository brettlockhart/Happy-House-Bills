<script setup lang="ts">
import { provideDashboardMemberBalances } from "~/composables/useMemberBalances";

provideDashboardMemberBalances();
</script>

<template>
  <slot />
</template>
