<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import NotificationBell from "~/components/NotificationBell.vue";
import HouseholdSwitcher from "~/components/HouseholdSwitcher.vue";

const { user, signOut } = useAuth();
const isNotificationsOpen = ref(false);
const isUserMenuOpen = ref(false);
const isMobileNavOpen = ref(false);

const theme = ref<"light" | "dark">(
  typeof document !== "undefined"
    ? (document.documentElement.getAttribute("data-theme") as "light" | "dark") || "light"
    : "light",
);

const isSidebarCollapsed = ref(
  typeof localStorage !== "undefined"
    ? localStorage.getItem("hhb-sidebar-collapsed") === "true"
    : false,
);

function toggleSidebar() {
  isSidebarCollapsed.value = !isSidebarCollapsed.value;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("hhb-sidebar-collapsed", String(isSidebarCollapsed.value));
  }
}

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

function handleSignOut() {
  closeUserMenu();
  signOut();
}

function closeUserMenu() {
  isUserMenuOpen.value = false;
}

function closeMobileNav() {
  isMobileNavOpen.value = false;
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
    if (e.key === "Escape" && isMobileNavOpen.value) {
      isMobileNavOpen.value = false;
    }
  });
}
</script>

<template>
  <div class="hhb-app">
    <a href="#hhb-main-content" class="hhb-skip-link">Skip to main content</a>

    <!-- Top header (full width, dominant) -->
    <header class="hhb-app-header">
      <div class="hhb-app-header__left">
        <button
          class="hhb-mobile-nav-toggle"
          aria-label="Toggle navigation"
          aria-expanded="false"
          @click="isMobileNavOpen = !isMobileNavOpen"
        >
          <span aria-hidden="true">&#9776;</span>
        </button>
        <NuxtLink to="/" class="hhb-brand" aria-label="TallyDuo home">
          <span class="hhb-brand__mark" aria-hidden="true">&#8962;</span>
          <span class="hhb-brand__text">TallyDuo</span>
        </NuxtLink>
      </div>

      <div class="hhb-app-header__right">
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

    <!-- Body: sidebar + content -->
    <div class="hhb-body">
      <!-- Left sidebar (subnav) -->
      <aside
        class="hhb-sidebar"
        :class="{ 'is-open': isMobileNavOpen, 'is-collapsed': isSidebarCollapsed }"
      >
        <!-- Collapse toggle -->
        <button
          class="hhb-sidebar-toggle"
          :aria-label="isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          :aria-expanded="!isSidebarCollapsed"
          @click="toggleSidebar"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="isSidebarCollapsed" d="M9 18l6-6-6-6" />
            <path v-else d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <!-- Household switcher at the top -->
        <div class="hhb-sidebar-section">
          <HouseholdSwitcher />
        </div>

        <nav class="hhb-sidebar-nav" aria-label="Primary">
          <NuxtLink to="/" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Dashboard' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
              </svg>
            </span>
            <span class="hhb-sidebar-link__text">Dashboard</span>
          </NuxtLink>
          <NuxtLink to="/analytics" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Analytics' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 3v18h18" />
                <path d="M7 14l4-4 3 3 5-5" />
              </svg>
            </span>
            <span class="hhb-sidebar-link__text">Analytics</span>
          </NuxtLink>
          <NuxtLink to="/partner" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Partner' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <span class="hhb-sidebar-link__text">Partner</span>
          </NuxtLink>
          <NuxtLink to="/billing" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Billing' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="1" y="4" width="22" height="16" rx="2" />
                <path d="M1 10h22" />
              </svg>
            </span>
            <span class="hhb-sidebar-link__text">Billing</span>
          </NuxtLink>
        </nav>

        <div class="hhb-sidebar-footer">
          <NuxtLink to="/settings" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Settings' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </span>
            <span class="hhb-sidebar-link__text">Settings</span>
          </NuxtLink>
        </div>
      </aside>

      <!-- Mobile nav overlay -->
      <div v-if="isMobileNavOpen" class="hhb-sidebar-overlay" @click="closeMobileNav" />

      <!-- Main content (centered, max-width 900px) -->
      <main id="hhb-main-content" class="hhb-app-main" tabindex="-1">
        <div class="hhb-content">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
/* Skip link */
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
.hhb-skip-link:focus { top: 0; }

/* App layout */
.hhb-app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* Top header — full width */
.hhb-app-header {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--hhb-space-4);
  height: 56px;
  background: var(--hhb-color-bg-elevated);
  border-bottom: 1px solid var(--hhb-color-border);
}

.hhb-app-header__left {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
}

.hhb-app-header__right {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
}

/* Mobile nav toggle (hidden on desktop) */
.hhb-mobile-nav-toggle {
  display: none;
  background: none;
  border: none;
  font-size: 1.25rem;
  cursor: pointer;
  padding: var(--hhb-space-1);
  color: var(--hhb-color-text);
  min-height: 40px;
  min-width: 40px;
}

/* Brand */
.hhb-brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  text-decoration: none;
  color: var(--hhb-color-primary);
  font-weight: var(--hhb-font-bold);
  font-size: var(--hhb-text-lg);
}

.hhb-brand__mark {
  font-size: 1.25rem;
}

/* Body: sidebar + content */
.hhb-body {
  display: flex;
  flex: 1;
  min-height: 0;
}

/* Left sidebar */
.hhb-sidebar {
  width: 275px;
  flex-shrink: 0;
  padding: var(--hhb-space-3) var(--hhb-space-2);
  background: var(--hhb-color-bg-elevated);
  border-right: 1px solid var(--hhb-color-border);
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  transition: width var(--hhb-transition-slow);
}

.hhb-sidebar.is-collapsed {
  width: 60px;
}

.hhb-sidebar-section {
  padding: 0 var(--hhb-space-1);
  margin-bottom: var(--hhb-space-2);
}

.hhb-sidebar-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: var(--hhb-space-1);
  border: none;
  border-radius: var(--hhb-radius-sm);
  background: transparent;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  min-height: 36px;
  margin-bottom: var(--hhb-space-2);
  transition: background var(--hhb-transition), color var(--hhb-transition);
}

.hhb-sidebar-toggle:hover {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text);
}

.hhb-sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.hhb-sidebar-link {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  text-decoration: none;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  transition: all var(--hhb-transition);
  white-space: nowrap;
}

.hhb-sidebar-link:hover {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
}

.hhb-sidebar-link.is-active {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
  font-weight: var(--hhb-font-semibold);
}

.hhb-sidebar-link__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  flex-shrink: 0;
}

.hhb-sidebar-link__text {
  transition: opacity var(--hhb-transition);
}

.is-collapsed .hhb-sidebar-link__text {
  opacity: 0;
  width: 0;
  overflow: hidden;
}

.is-collapsed .hhb-sidebar-link {
  justify-content: center;
  padding: var(--hhb-space-2);
}

.hhb-sidebar-footer {
  margin-top: auto;
  padding-top: var(--hhb-space-3);
  border-top: 1px solid var(--hhb-color-border);
}

/* Main content — centered, max-width 900px */
.hhb-app-main {
  flex: 1;
  padding: var(--hhb-space-6) var(--hhb-space-4);
  overflow-y: auto;
}

.hhb-content {
  max-width: 900px;
  margin: 0 auto;
  width: 100%;
}

/* User menu */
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
  min-height: 40px;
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

/* User menu dropdown */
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

/* Mobile nav overlay */
.hhb-sidebar-overlay {
  position: fixed;
  inset: 56px 0 0 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 90;
}

/* Responsive: mobile */
@media (max-width: 768px) {
  .hhb-mobile-nav-toggle {
    display: inline-flex;
  }

  .hhb-sidebar {
    position: fixed;
    top: 56px;
    left: 0;
    bottom: 0;
    width: 240px;
    z-index: 95;
    transform: translateX(-100%);
    transition: transform var(--hhb-transition);
  }
  .hhb-sidebar.is-open {
    transform: translateX(0);
  }
  .hhb-sidebar.is-collapsed {
    width: 240px;
  }
  .is-collapsed .hhb-sidebar-link__text {
    opacity: 1;
    width: auto;
    overflow: visible;
  }
  .is-collapsed .hhb-sidebar-link {
    justify-content: flex-start;
    padding: var(--hhb-space-2) var(--hhb-space-3);
  }
  .hhb-sidebar-toggle {
    display: none;
  }

  .hhb-user__name {
    display: none;
  }

  .hhb-app-main {
    padding: var(--hhb-space-4) var(--hhb-space-3);
  }

  .hhb-content {
    max-width: 100%;
  }
}
</style>