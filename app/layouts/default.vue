<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import NotificationBell from "~/components/NotificationBell.vue";

const { user, signOut } = useAuth();
const isNotificationsOpen = ref(false);
const isUserMenuOpen = ref(false);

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

if (typeof document !== "undefined") {
  applyTheme(theme.value);
}

const displayName = computed(() => {
  if (user.value?.fullName) return user.value.fullName;
  if (user.value?.email) return user.value.email;
  return "My Account";
});
const initials = computed(() => {
  const name = displayName.value.trim();
  if (!name) return "TD";
  const parts = name.split(/[\s@]+/);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
});

function handleNotificationNavigate(path: string) {
  isNotificationsOpen.value = false;
  navigateTo(path);
}

function closeUserMenu() {
  isUserMenuOpen.value = false;
}

function handleSignOut() {
  closeUserMenu();
  signOut();
}

// Close menu when clicking outside
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    if (isUserMenuOpen.value && !(e.target as HTMLElement)?.closest?.(".hhb-user-menu-container")) {
      isUserMenuOpen.value = false;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isUserMenuOpen.value) {
      isUserMenuOpen.value = false;
    }
  });
}
</script>

<template>
  <div class="hhb-app">
    <a href="#hhb-main-content" class="hhb-skip-link">Skip to main content</a>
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
        </nav>

        <div class="hhb-spacer" />

        <NotificationBell
          v-model="isNotificationsOpen"
          @navigate="handleNotificationNavigate"
        />

        <div class="hhb-user-menu-container">
          <button
            class="hhb-user"
            :title="displayName"
            :aria-expanded="isUserMenuOpen"
            aria-haspopup="menu"
            @click.stop="isUserMenuOpen = !isUserMenuOpen"
          >
            <span class="hhb-user__avatar" aria-hidden="true">{{ initials.toUpperCase() }}</span>
            <span class="hhb-user__name">{{ displayName }}</span>
            <span class="hhb-user__chevron" :class="{ 'is-open': isUserMenuOpen }" aria-hidden="true">&#9662;</span>
          </button>

          <div v-if="isUserMenuOpen" class="hhb-user-menu" role="menu" @click.stop>
            <NuxtLink to="/settings" class="hhb-user-menu__item" role="menuitem" @click="closeUserMenu">
              <span aria-hidden="true">&#9881;</span>
              Settings
            </NuxtLink>
            <button class="hhb-user-menu__item" role="menuitem" @click="toggleTheme(); closeUserMenu()">
              <span v-if="theme === 'light'" aria-hidden="true">&#9790;</span>
              <span v-else aria-hidden="true">&#9728;</span>
              {{ theme === 'light' ? 'Dark mode' : 'Light mode' }}
            </button>
            <div class="hhb-user-menu__divider" />
            <button class="hhb-user-menu__item hhb-user-menu__item--danger" role="menuitem" @click="handleSignOut">
              <span aria-hidden="true">&#8634;</span>
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </header>

    <main id="hhb-main-content" class="hhb-app-main" tabindex="-1">
      <div class="hhb-container">
        <slot />
      </div>
    </main>
  </div>
</template>

<style scoped>
.hhb-skip-link {
  position: absolute;
  top: -100px;
  left: 0;
  padding: var(--hhb-space-2) var(--hhb-space-4);
  background: var(--hhb-color-primary);
  color: white;
  text-decoration: none;
  font-size: var(--hhb-text-sm);
  z-index: 1000;
  border-radius: 0 0 var(--hhb-radius) 0;
}

.hhb-skip-link:focus {
  top: 0;
}

.hhb-user-menu-container {
  position: relative;
}

.hhb-user {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border-radius: var(--hhb-radius-full);
  border: 1px solid var(--hhb-color-border);
  background: var(--hhb-color-bg-elevated);
  cursor: pointer;
  transition: border-color var(--hhb-transition);
  min-height: 44px;
}

.hhb-user:hover {
  border-color: var(--hhb-color-border-strong);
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
  max-width: 10rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hhb-user__chevron {
  font-size: 0.625rem;
  color: var(--hhb-color-text-muted);
  transition: transform var(--hhb-transition);
}

.hhb-user__chevron.is-open {
  transform: rotate(180deg);
}

.hhb-user-menu {
  position: absolute;
  top: calc(100% + var(--hhb-space-1));
  right: 0;
  min-width: 12rem;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  box-shadow: var(--hhb-shadow-md);
  padding: var(--hhb-space-1);
  z-index: 1000;
}

.hhb-user-menu__item {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  width: 100%;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: none;
  background: none;
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  text-decoration: none;
  border-radius: var(--hhb-radius-sm);
  cursor: pointer;
  transition: background var(--hhb-transition);
  text-align: left;
}

.hhb-user-menu__item:hover {
  background: var(--hhb-color-bg-alt);
}

.hhb-user-menu__item--danger {
  color: var(--hhb-color-error);
}

.hhb-user-menu__item--danger:hover {
  background: var(--hhb-color-error-subtle);
}

.hhb-user-menu__divider {
  height: 1px;
  background: var(--hhb-color-border);
  margin: var(--hhb-space-1) 0;
}

.shell-nav {
  margin-left: var(--hhb-space-4);
  display: flex;
  gap: var(--hhb-space-1);
}

.hhb-nav-link {
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
  text-decoration: none;
  transition: all var(--hhb-transition);
}

.hhb-nav-link:hover {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-alt);
}

.hhb-nav-link.is-active {
  color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
}

@media (max-width: 640px) {
  .hhb-user__name {
    display: none;
  }
  .hhb-user__chevron {
    display: none;
  }
  .hhb-brand__text {
    font-size: var(--hhb-text-base);
  }
  .shell-nav {
    margin-left: var(--hhb-space-1);
  }
  .hhb-nav-link {
    padding: var(--hhb-space-1) var(--hhb-space-2);
    font-size: var(--hhb-text-xs);
  }
  .hhb-user {
    padding: var(--hhb-space-1);
  }
  .hhb-user__avatar {
    width: 1.5rem;
    height: 1.5rem;
  }
}
</style>