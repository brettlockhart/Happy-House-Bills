import { computed, getCurrentInstance, onUnmounted, ref } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useAuthClient } from "~/composables/useAuthClient";

export function useVerifyEmailBanner() {
  const { emailVerified, user } = useAuth();
  const authClient = useAuthClient();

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
    if (!user.value?.email) return;
    resendingCode.value = true;
    resendError.value = null;
    try {
      const origin = typeof window !== "undefined" && window.location ? window.location.origin : "https://tallyduo.com";
      const result = await authClient.sendVerificationEmail({
        email: user.value.email,
        callbackURL: `${origin}/verify-email`,
      });
      if (result.error) throw new Error(result.error.message);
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

