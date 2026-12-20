import { computed, getCurrentInstance, onUnmounted, ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";

export function useVerifyEmailBanner() {
  const { emailVerified, sessionToken } = useAuth();
  const convexClient = useConvexClient();

  const verifyDismissed = ref(false);
  const resendingCode = ref(false);
  const resendError = ref<string | null>(null);
  const resendSent = ref(false);
  let resendResetTimer: ReturnType<typeof setTimeout> | undefined;

  if (getCurrentInstance()) {
    onUnmounted(() => {
      if (resendResetTimer) clearTimeout(resendResetTimer);
    });
  }

  const showVerifyNag = computed(() => !emailVerified.value && !verifyDismissed.value);

  function dismiss() {
    verifyDismissed.value = true;
  }

  async function handleResendCode() {
    if (!sessionToken.value) return;
    resendingCode.value = true;
    resendError.value = null;
    try {
      await convexClient.action(api.authAuth.sendVerificationCode, {
        sessionToken: sessionToken.value,
      });
      resendSent.value = true;
      if (resendResetTimer) clearTimeout(resendResetTimer);
      resendResetTimer = setTimeout(() => {
        resendSent.value = false;
      }, 3000);
    } catch (error: unknown) {
      console.error("[email] Verification resend failed", error);
      resendError.value = "Could not send verification email. Please try again.";
    } finally {
      resendingCode.value = false;
    }
  }

  return {
    showVerifyNag,
    verifyDismissed,
    resendingCode,
    resendSent,
    resendError,
    handleResendCode,
    dismiss,
  };
}
