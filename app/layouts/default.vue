<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import NotificationBell from "~/components/NotificationBell.vue";

const { user } = useAuth();
const isNotificationsOpen = ref(false);

const theme = ref<"light" | "dark">(
  typeof document !== "undefined"
    ? (document.documentElement.getAttribute("data-theme") as "light" | "dark") || "light"
    : "light",
);

function applyTheme(t: "light" | "dark") {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", t);
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("hhb-theme", t);
  }
}

function toggleTheme() {
  theme.value = theme.value === "light" ? "dark" : "light";
  applyTheme(theme.value);
}

// Apply theme on mount
if (typeof document !== "undefined") {
  applyTheme(theme.value);
}

const displayName = computed(() => user.value?.fullName || "Our Household");
const initials = computed(() => {
  const name = displayName.value.trim();
  if (!name) return "HH";
  const parts = name.split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
});

function handleNotificationNavigate(path: string) {
  isNotificationsOpen.value = false;
  navigateTo(path);
}
</script>

<template>
  <div class="hhb-app">
    <header class="hhb-app-header">
      <div class="hhb-container hhb-app-header__inner">
        <NuxtLink to="/" class="hhb-brand" aria-label="TallyDuo home">
          <span class="hhb-brand__mark" aria-hidden="true">&#8962;</span>
          <span class="hhb-brand__text">TallyDuo</span>
        </NuxtLink>

        <nav class="hhb-nav shell-nav" aria-label="Primary">
          <NuxtLink to="/" class="hhb-nav-link" active-class="is-active">
            Dashboard
          </NuxtLink>
          <NuxtLink to="/analytics" class="hhb-nav-link" active-class="is-active">
            Analytics
          </NuxtLink>
          <NuxtLink to="/settings" class="hhb-nav-link" active-class="is-active">
            Settings
          </NuxtLink>
        </nav>

        <div class="hhb-spacer" />

        <button
          class="hhb-theme-toggle"
          :aria-label="theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'"
          :title="theme === 'light' ? 'Dark mode' : 'Light mode'"
          @click="toggleTheme"
        >
          <span v-if="theme === 'light'" aria-hidden="true">&#9790;</span>
          <span v-else aria-hidden="true">&#9728;</span>
        </button>

        <NotificationBell
          v-model="isNotificationsOpen"
          @navigate="handleNotificationNavigate"
        />

        <div class="hhb-user" :title="displayName">
          <span class="hhb-user__avatar" aria-hidden="true">{{ initials.toUpperCase() }}</span>
          <span class="hhb-user__name">{{ displayName }}</span>
        </div>
      </div>
    </header>

    <main class="hhb-app-main">
      <div class="hhb-container">
        <slot />
      </div>
    </main>
  </div>
</template>

<style scoped>
.hhb-user {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border-radius: var(--hhb-radius-full);
  border: 1px solid var(--hhb-color-border);
  background: var(--hhb-color-bg-elevated);
}
.hhb-user__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}
.hhb-user__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  max-width: 12rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shell-nav {
  margin-left: var(--hhb-space-4);
}

.hhb-theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
  font-size: 1rem;
  min-height: 2rem;
  min-width: 2rem;
  transition: all var(--hhb-transition);
}
.hhb-theme-toggle:hover {
  border-color: var(--hhb-color-border-strong);
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .hhb-user__name {
    display: none;
  }
  .hhb-brand__text {
    font-size: var(--hhb-text-base);
  }
  .shell-nav {
    margin-left: var(--hhb-space-2);
  }
}
</style>
