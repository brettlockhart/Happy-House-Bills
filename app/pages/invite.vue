<template>
  <div class="invite-page">
    <div class="invite-container">
      <div v-if="!token" class="invite-error">
        <h1 class="invite-title">Invalid invitation</h1>
        <p class="invite-subtitle">No invitation token was provided.</p>
        <a href="/" class="invite-link">Go to home</a>
      </div>

      <div v-else-if="!isSignedIn" class="invite-auth">
        <h1 class="invite-title">Sign in to join your group</h1>
        <p class="invite-subtitle">
          Sign in or create an account with the invited email address to accept this invitation.
        </p>
        <AuthForm @authenticated="handleAuthenticated" />
      </div>

      <div v-else-if="loading" class="invite-loading">
        <h1 class="invite-title">Accepting invitation&hellip;</h1>
        <p class="invite-subtitle">Please wait while we add you to your shared group.</p>
      </div>

      <div v-else-if="errorMessage" class="invite-error">
        <h1 class="invite-title">Invitation could not be accepted</h1>
        <p class="invite-subtitle">{{ errorMessage }}</p>
        <a href="/" class="invite-link">Go to home</a>
      </div>

      <div v-else-if="accepted" class="invite-success">
        <h1 class="invite-title">Joined {{ orgName }}!</h1>
        <p class="invite-subtitle">
          You've joined {{ orgName || "your group" }}! You can now start tracking expenses together.
        </p>
        <button class="invite-btn" @click="goToDashboard">Go to dashboard</button>
      </div>

      <div v-else class="invite-error">
        <h1 class="invite-title">Invitation expired</h1>
        <p class="invite-subtitle">This invitation link is no longer valid.</p>
        <a href="/" class="invite-link">Go to home</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useOrgs } from "~/composables/useOrgs";
import { useSeedPreferences } from "~/composables/useSeedPreferences";
import { useAuth } from "~/composables/useAuth";
import AuthForm from "~/components/AuthForm.vue";

const route = useRoute();
const token = computed(() => {
  const raw = route.query.token;
  return typeof raw === "string" ? raw : "";
});
const { acceptInvite } = useOrgs();
const { seedPreferencesForNewMembership } = useSeedPreferences();
const { isSignedIn, userId } = useAuth();

const loading = ref(false);
const errorMessage = ref("");
const accepted = ref(false);
const orgName = ref("");

async function handleAccept() {
  if (!token.value || !isSignedIn.value || loading.value || accepted.value) return;
  loading.value = true;
  errorMessage.value = "";

  try {
    const result = await acceptInvite({ token: token.value });
    accepted.value = true;
    orgName.value = result.orgName ?? "your group";
    await seedPreferencesForNewMembership(result.orgId);
  } catch (e: unknown) {
    errorMessage.value =
      (e as Error)?.message ?? "Unable to accept invitation. Please try again.";
  } finally {
    loading.value = false;
  }
}

function handleAuthenticated() {
  void handleAccept();
}

function goToDashboard() {
  navigateTo("/");
}

watch(
  [isSignedIn, userId, token],
  ([signedIn]) => {
    if (signedIn && token.value && !accepted.value && !errorMessage.value) {
      void handleAccept();
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.invite-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
}

.invite-container {
  max-width: 400px;
  width: 100%;
}

.invite-title {
  font-size: var(--hhb-text-2xl);
  color: var(--hhb-color-text);
  margin-bottom: var(--hhb-space-2);
}

.invite-subtitle {
  color: var(--hhb-color-text-secondary);
  margin-bottom: var(--hhb-space-5);
  line-height: var(--hhb-leading-normal);
}

.invite-loading {
  text-align: center;
}

.invite-error,
.invite-success {
  text-align: center;
}

.invite-link {
  display: inline-block;
  margin-top: 1rem;
  color: var(--hhb-color-primary);
  text-decoration: none;
  font-size: var(--hhb-text-sm);
}

.invite-link:hover {
  text-decoration: underline;
}

.invite-btn {
  width: 100%;
  padding: var(--hhb-space-3);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  cursor: pointer;
  margin-top: var(--hhb-space-2);
}

.invite-btn:hover {
  background: var(--hhb-color-primary-dark);
}
</style>
