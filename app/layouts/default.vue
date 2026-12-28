<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import NotificationBell from "~/components/NotificationBell.vue";
import FlyoutMenu from "~/components/FlyoutMenu.vue";
import HouseholdSwitcher from "~/components/HouseholdSwitcher.vue";
import CommandPalette from "~/components/CommandPalette.vue";
import ExpenseDialogHost from "~/components/ExpenseDialogHost.vue";
import VerifyEmailBanner from "~/components/VerifyEmailBanner.vue";
import Icon from "~/components/Icon.vue";
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import { useAccentTheme } from "~/composables/useAccentTheme";

useAccentTheme();

const { user, signOut } = useAuth();
const { openAdd: openAddExpense } = useExpenseDialog();
const isNotificationsOpen = ref(false);
const isUserMenuOpen = ref(false);
const isMobileNavOpen = ref(false);
const isCommandPaletteOpen = ref(false);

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

if (typeof document !== "undefined") {
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      isCommandPaletteOpen.value = !isCommandPaletteOpen.value;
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
          <Icon name="menu" :size="22" />
        </button>
        <NuxtLink to="/" class="hhb-brand" aria-label="TallyDuo home">
          <span class="hhb-brand__mark" aria-hidden="true"><Icon name="brand" :size="20" /></span>
          <span class="hhb-brand__text">TallyDuo</span>
        </NuxtLink>
      </div>

      <div class="hhb-app-header__right">
        <button
          type="button"
          class="hhb-btn hhb-btn--ghost hhb-btn--icon hhb-header-search"
          aria-label="Open command palette (Ctrl+K)"
          title="Search commands (Ctrl+K)"
          @click="isCommandPaletteOpen = true"
        >
          <Icon name="search" :size="20" />
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--primary hhb-header-add"
          aria-label="Add Expense"
          title="Add Expense"
          @click="openAddExpense()"
        >
          <Icon name="plus" :size="16" />
          <span class="hhb-header-add__label">Add Expense</span>
        </button>
        <NotificationBell
          v-model="isNotificationsOpen"
          @navigate="handleNotificationNavigate"
        />

        <FlyoutMenu
          v-model:open="isUserMenuOpen"
          class="hhb-user-menu-container"
          placement="bottom-end"
          :offset="8"
          role="menu"
          aria-label="User menu"
          teleport
          scrim
          panel-class="hhb-user-menu hhb-flyout--menu"
        >
          <template #trigger="{ open: isOpen, panelId }">
            <button
              class="hhb-user"
              :title="displayName"
              :aria-expanded="isOpen"
              :aria-controls="isOpen ? panelId : undefined"
              aria-haspopup="menu"
            >
              <span class="hhb-user__avatar" aria-hidden="true">{{ initials.toUpperCase() }}</span>
              <span class="hhb-user__name">{{ displayName }}</span>
              <span class="hhb-user__chevron" :class="{ 'is-open': isOpen }" aria-hidden="true"><Icon name="chevron-down" :size="10" /></span>
            </button>
          </template>

          <NuxtLink to="/settings?tab=account" class="hhb-user-menu__item" role="menuitem" @click="closeUserMenu()">
            <Icon name="settings" :size="16" />
            Settings
          </NuxtLink>
          <NuxtLink to="/billing" class="hhb-user-menu__item" role="menuitem" @click="closeUserMenu()">
            <Icon name="credit-card" :size="16" />
            Billing &amp; plan
          </NuxtLink>
          <div class="hhb-user-menu__divider" />
          <button class="hhb-user-menu__item" role="menuitem" @click="toggleTheme(); closeUserMenu()">
            <Icon v-if="theme === 'light'" name="moon" :size="16" />
            <Icon v-else name="sun" :size="16" />
            {{ theme === 'light' ? 'Dark mode' : 'Light mode' }}
          </button>
          <div class="hhb-user-menu__divider" />
          <button class="hhb-user-menu__item hhb-user-menu__item--danger" role="menuitem" @click="handleSignOut">
            <Icon name="log-out" :size="16" />
            Sign Out
          </button>
        </FlyoutMenu>
      </div>
    </header>

    <CommandPalette v-model:open="isCommandPaletteOpen" @toggle-theme="toggleTheme()" />
    <ExpenseDialogHost />

    <!-- Body: sidebar + content -->
    <div class="hhb-body">
      <!-- Left sidebar (subnav) -->
      <aside
        class="hhb-sidebar"
        :class="{ 'is-open': isMobileNavOpen, 'is-collapsed': isSidebarCollapsed }"
      >
        <!-- Household switcher — distinct group at the top -->
        <div class="hhb-sidebar-section hhb-sidebar-section--switcher">
          <HouseholdSwitcher :collapsed="isSidebarCollapsed" />
        </div>

        <nav class="hhb-sidebar-nav" aria-label="Primary">
          <NuxtLink to="/" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Dashboard' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="layout-grid" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Dashboard</span>
          </NuxtLink>
          <NuxtLink to="/expenses" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Expenses' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="receipt" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Expenses</span>
          </NuxtLink>
          <NuxtLink to="/analytics" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Analytics' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="trending-up" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Analytics</span>
          </NuxtLink>
          <NuxtLink to="/partner" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Sharing with…' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="users" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Sharing with…</span>
          </NuxtLink>
        </nav>

        <div class="hhb-sidebar-group-label" :class="{ 'is-collapsed': isSidebarCollapsed }">Tools</div>
        <nav class="hhb-sidebar-nav" aria-label="Tools">
          <NuxtLink to="/recurring" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Recurring' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="repeat" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Recurring</span>
          </NuxtLink>
          <NuxtLink to="/receipts" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Receipts' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="image" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Receipts</span>
          </NuxtLink>
          <NuxtLink to="/activity" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Activity' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="activity" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Activity</span>
          </NuxtLink>
          <NuxtLink to="/planning" class="hhb-sidebar-link" active-class="is-active" :title="isSidebarCollapsed ? 'Planning' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="target" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Planning</span>
          </NuxtLink>
        </nav>

        <div class="hhb-sidebar-footer">
          <div class="hhb-sidebar-footer__toggle-row">
            <button
              class="hhb-sidebar-toggle"
              :aria-label="isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
              :aria-expanded="!isSidebarCollapsed"
              @click="toggleSidebar"
            >
              <span class="hhb-sidebar-toggle__icon" :class="{ 'is-collapsed': isSidebarCollapsed }" aria-hidden="true">
                <Icon name="chevron-left" :size="16" />
              </span>
            </button>
          </div>
          <NuxtLink to="/settings" class="hhb-sidebar-link hhb-sidebar-footer__link" active-class="is-active" :title="isSidebarCollapsed ? 'Settings' : ''" @click="closeMobileNav">
            <span class="hhb-sidebar-link__icon" aria-hidden="true"><Icon name="settings" :size="18" /></span>
            <span class="hhb-sidebar-link__text">Settings</span>
          </NuxtLink>
        </div>
      </aside>

      <!-- Mobile nav overlay -->
      <div v-if="isMobileNavOpen" class="hhb-sidebar-overlay" @click="closeMobileNav" />

      <!-- Main content (centered, max-width 900px) -->
      <main id="hhb-main-content" class="hhb-app-main" tabindex="-1">
        <div class="hhb-content">
          <VerifyEmailBanner />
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
  color: var(--hhb-color-primary-contrast);
  text-decoration: none;
  font-size: var(--hhb-text-sm);
  z-index: var(--hhb-z-popover);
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
  z-index: var(--hhb-z-header);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--hhb-space-4);
  height: var(--hhb-header-height);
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

.hhb-header-add {
  flex-shrink: 0;
}

.hhb-header-add__label {
  white-space: nowrap;
}

/* Mobile nav toggle (hidden on desktop) */
.hhb-mobile-nav-toggle {
  display: none;
  background: none;
  border: none;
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
  font-family: var(--hhb-font-sans);
  font-weight: var(--hhb-font-bold);
  font-size: var(--hhb-text-lg);
}

/* Body: sidebar + content */
.hhb-body {
  display: flex;
  flex: 1;
  min-height: 0;
}

/* Left sidebar */
.hhb-sidebar {
  position: sticky;
  top: var(--hhb-header-height);
  height: calc(100dvh - var(--hhb-header-height));
  align-self: flex-start;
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
  padding: 0;
  margin-bottom: var(--hhb-space-2);
}

.hhb-sidebar-section--switcher {
  padding-bottom: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
  border-bottom: 1px solid var(--hhb-color-border);
  transition: border-color var(--hhb-transition-slow);
}

.hhb-sidebar-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-1);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-sm);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-sidebar-icon);
  cursor: pointer;
  min-height: 32px;
  min-width: 32px;
  transition: background var(--hhb-transition), color var(--hhb-transition), border-color var(--hhb-transition);
}

.hhb-sidebar-toggle:hover {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text);
  border-color: var(--hhb-color-border-strong);
}

.hhb-sidebar-toggle__icon {
  display: inline-flex;
  transition: transform var(--hhb-transition-slow);
}

.hhb-sidebar-toggle__icon.is-collapsed {
  transform: rotate(180deg);
}

.hhb-sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hhb-sidebar-group-label {
  padding: var(--hhb-space-3) var(--hhb-space-3) var(--hhb-space-1);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: var(--hhb-letter-wide);
  text-transform: uppercase;
  color: var(--hhb-color-sidebar-text);
}

.hhb-sidebar-group-label.is-collapsed {
  display: none;
}

.hhb-sidebar-link {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  text-decoration: none;
  color: var(--hhb-color-sidebar-text);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  transition: background var(--hhb-transition), color var(--hhb-transition),
    gap var(--hhb-transition-slow), padding var(--hhb-transition-slow);
  white-space: nowrap;
}

.hhb-sidebar-link:hover {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-sidebar-strong);
}

.hhb-sidebar-link.is-active {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-sidebar-active);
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
  flex: 1 1 0%;
  min-width: 0;
  max-width: 20rem;
  overflow: hidden;
  white-space: nowrap;
  transition: opacity var(--hhb-transition-slow), max-width var(--hhb-transition-slow);
}

.is-collapsed .hhb-sidebar-link__text {
  opacity: 0;
  max-width: 0;
}

.is-collapsed .hhb-sidebar-link {
  gap: 0;
  padding-left: calc(var(--hhb-space-2) + var(--hhb-space-1) / 2);
  padding-right: calc(var(--hhb-space-2) + var(--hhb-space-1) / 2);
}

.is-collapsed .hhb-sidebar-footer__toggle-row {
  padding-right: calc(var(--hhb-space-2) - var(--hhb-space-1) / 2);
}

.hhb-sidebar-footer {
  margin-top: auto;
  padding-top: var(--hhb-space-2);
}

.hhb-sidebar-footer__toggle-row {
  display: flex;
  justify-content: flex-end;
  padding: 0 var(--hhb-space-1) var(--hhb-space-2);
  transition: padding var(--hhb-transition-slow);
}

.hhb-sidebar-footer__link {
  border-top: 1px solid var(--hhb-color-border);
  padding-top: var(--hhb-space-3);
  margin-top: var(--hhb-space-1);
}

/* Main content — centered, max-width 900px */
.hhb-app-main {
  flex: 1;
  padding: var(--hhb-space-6);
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
  display: inline-flex;
  align-items: center;
  color: var(--hhb-color-text-muted);
  transition: transform var(--hhb-transition);
}
.hhb-user__chevron.is-open {
  transform: rotate(180deg);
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
.hhb-user-menu__item:hover,
.hhb-user-menu__item:focus-visible {
  background: var(--hhb-color-bg-sunken);
}
.hhb-user-menu__item--danger {
  color: var(--hhb-color-error);
}
.hhb-user-menu__item--danger:hover,
.hhb-user-menu__item--danger:focus-visible {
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
  inset: var(--hhb-header-height) 0 0 0;
  background: var(--hhb-color-scrim);
  z-index: var(--hhb-z-overlay);
}

/* Responsive: mobile */
@media (max-width: 768px) {
  .hhb-mobile-nav-toggle {
    display: inline-flex;
  }

  .hhb-sidebar {
    position: fixed;
    top: var(--hhb-header-height);
    left: 0;
    bottom: 0;
    width: 240px;
    z-index: var(--hhb-z-drawer);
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
    max-width: 20rem;
  }
  .is-collapsed .hhb-sidebar-link {
    gap: var(--hhb-space-3);
    padding-left: var(--hhb-space-3);
    padding-right: var(--hhb-space-3);
  }
  .hhb-sidebar-toggle {
    display: none;
  }

  .hhb-user__name {
    display: none;
  }

  .hhb-content {
    max-width: 100%;
  }
}

@media (max-width: 640px) {
  .hhb-app-main {
    padding: var(--hhb-space-4);
  }

  .hhb-header-search {
    display: none;
  }

  .hhb-header-add {
    padding-inline: var(--hhb-space-2);
  }

  .hhb-header-add__label {
    display: none;
  }
}
</style>