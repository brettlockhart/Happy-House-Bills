import { computed, ref, type Ref } from "vue";
import { totpQrDataUri } from "~/utils/totpQr";

interface TwoFactorResult {
  data?: unknown;
  error?: { message?: string } | null;
}

interface TwoFactorClientLike {
  twoFactor: {
    enable: (args: { password: string }) => Promise<TwoFactorResult>;
    verifyTotp: (args: { code: string }) => Promise<TwoFactorResult>;
    disable: (args: { password: string }) => Promise<TwoFactorResult>;
  };
}

export function useTwoFactorSettings(
  authClient: TwoFactorClientLike,
  initiallyEnabled: Ref<boolean>,
) {
  const localOverride = ref<boolean | null>(null);
  const isTwoFactorEnabled = computed(
    () => localOverride.value ?? initiallyEnabled.value,
  );
  const showTwoFactorSetup = ref(false);
  const setupData = ref<{ totpURI: string; backupCodes: string[] } | null>(null);
  const qrDataUri = computed(() =>
    setupData.value ? totpQrDataUri(setupData.value.totpURI) : null,
  );
  const password = ref("");
  const code = ref("");
  const setupLoading = ref(false);
  const setupError = ref<string | null>(null);
  const success = ref(false);
  const showDisable = ref(false);
  const disablePassword = ref("");
  const disableLoading = ref(false);
  const disableError = ref<string | null>(null);

  function resetSetup() {
    showTwoFactorSetup.value = false;
    setupData.value = null;
    password.value = "";
    code.value = "";
    setupError.value = null;
  }

  async function startSetup() {
    setupError.value = null;
    if (!password.value) {
      setupError.value = "Enter your password to continue.";
      return;
    }
    setupLoading.value = true;
    try {
      const result = await authClient.twoFactor.enable({ password: password.value });
      if (result.error) throw new Error(result.error.message || "Could not start 2FA setup.");
      const data = result.data as { totpURI?: string; backupCodes?: string[] | string } | null;
      const backupCodes = Array.isArray(data?.backupCodes)
        ? data.backupCodes
        : typeof data?.backupCodes === "string"
          ? [data.backupCodes]
          : [];
      setupData.value = { totpURI: data?.totpURI ?? "", backupCodes };
      password.value = "";
    } catch (error: unknown) {
      setupError.value = (error as Error)?.message || "Could not start 2FA setup.";
    } finally {
      setupLoading.value = false;
    }
  }

  async function confirmSetup() {
    setupError.value = null;
    const verifyCode = code.value.trim();
    if (!verifyCode) {
      setupError.value = "Enter the 6-digit code from your authenticator app.";
      return;
    }
    setupLoading.value = true;
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: verifyCode });
      if (result.error) throw new Error(result.error.message || "Invalid authentication code.");
      localOverride.value = true;
      success.value = true;
      resetSetup();
      setTimeout(() => { success.value = false; }, 5000);
    } catch (error: unknown) {
      setupError.value = (error as Error)?.message || "Invalid authentication code.";
    } finally {
      setupLoading.value = false;
    }
  }

  async function disable() {
    disableError.value = null;
    if (!disablePassword.value) {
      disableError.value = "Enter your password to continue.";
      return;
    }
    disableLoading.value = true;
    try {
      const result = await authClient.twoFactor.disable({ password: disablePassword.value });
      if (result.error) throw new Error(result.error.message || "Could not disable 2FA.");
      localOverride.value = false;
      showDisable.value = false;
      disablePassword.value = "";
      success.value = true;
      setTimeout(() => { success.value = false; }, 5000);
    } catch (error: unknown) {
      disableError.value = (error as Error)?.message || "Could not disable 2FA.";
    } finally {
      disableLoading.value = false;
    }
  }

  return {
    isTwoFactorEnabled,
    showTwoFactorSetup,
    setupData,
    qrDataUri,
    password,
    code,
    setupLoading,
    setupError,
    success,
    showDisable,
    disablePassword,
    disableLoading,
    disableError,
    resetSetup,
    startSetup,
    confirmSetup,
    disable,
  };
}
