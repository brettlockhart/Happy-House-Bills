<script setup lang="ts">
import AnalyticsDashboard from "~/components/AnalyticsDashboard.vue";
import NotificationBell from "~/components/NotificationBell.vue";
import GroupSwitcher from "~/components/GroupSwitcher.vue";

const isNotificationsOpen = ref(false);

function handleNotificationNavigate(path: string) {
  navigateTo(path);
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <NuxtLink to="/" class="hhb-back-link">&larr; Back</NuxtLink>
        <h1>Analytics</h1>
      </div>
      <div class="hhb-page-header__actions">
        <NotificationBell v-model="isNotificationsOpen" @navigate="handleNotificationNavigate" />
        <GroupSwitcher />
      </div>
    </header>

    <AnalyticsDashboard />
  </div>
</template>

<style scoped>
.hhb-page {
  max-width: 800px;
  margin: 0 auto;
  padding: var(--hhb-space-4);
}

.hhb-page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
  margin-bottom: var(--hhb-space-4);
}

.hhb-page-header__nav {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
}

.hhb-page-header__nav h1 {
  margin: 0;
}

.hhb-back-link {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  text-decoration: none;
  white-space: nowrap;
}

.hhb-back-link:hover {
  color: var(--hhb-color-primary);
}

.hhb-page-header__actions {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
}
</style>
