import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { useTwoFactorSettings } from "../../app/composables/useTwoFactorSettings";

function makeClient() {
  return {
    twoFactor: {
      enable: vi.fn(),
      verifyTotp: vi.fn(),
      disable: vi.fn(),
    },
  };
}

describe("useTwoFactorSettings", () => {
  it("enables 2FA with password confirmation, shows backup codes and confirms the TOTP code", async () => {
    const client = makeClient();
    client.twoFactor.enable.mockResolvedValue({
      data: { totpURI: "otpauth://totp/TallyDuo:user", backupCodes: ["one", "two"] },
      error: null,
    });
    client.twoFactor.verifyTotp.mockResolvedValue({ data: {}, error: null });
    const state = useTwoFactorSettings(client, ref(false));

    expect(state.isTwoFactorEnabled.value).toBe(false);
    state.showTwoFactorSetup.value = true;
    state.password.value = "StrongPass1!";
    await state.startSetup();
    expect(client.twoFactor.enable).toHaveBeenCalledWith({ password: "StrongPass1!" });
    expect(state.setupData.value).toEqual({
      totpURI: "otpauth://totp/TallyDuo:user",
      backupCodes: ["one", "two"],
    });
    expect(state.password.value).toBe("");

    state.code.value = "123456";
    await state.confirmSetup();
    expect(client.twoFactor.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    expect(state.isTwoFactorEnabled.value).toBe(true);
    expect(state.success.value).toBe(true);
    expect(state.showTwoFactorSetup.value).toBe(false);
    expect(state.setupData.value).toBeNull();
  });

  it("surfaces enable and verify errors without enabling 2FA", async () => {
    const client = makeClient();
    client.twoFactor.enable.mockResolvedValue({
      data: null,
      error: { message: "Invalid password" },
    });
    const state = useTwoFactorSettings(client, ref(false));
    state.password.value = "wrong";
    await state.startSetup();
    expect(state.setupError.value).toBe("Invalid password");
    expect(state.setupData.value).toBeNull();

    client.twoFactor.enable.mockResolvedValue({
      data: { totpURI: "otpauth://totp/TallyDuo:user", backupCodes: "single" },
      error: null,
    });
    state.password.value = "StrongPass1!";
    await state.startSetup();
    expect(state.setupData.value?.backupCodes).toEqual(["single"]);

    client.twoFactor.verifyTotp.mockResolvedValue({
      data: null,
      error: { message: "Invalid code" },
    });
    state.code.value = "000000";
    await state.confirmSetup();
    expect(state.setupError.value).toBe("Invalid code");
    expect(state.isTwoFactorEnabled.value).toBe(false);
  });

  it("disables 2FA with password confirmation", async () => {
    const client = makeClient();
    client.twoFactor.disable.mockResolvedValue({ data: {}, error: null });
    const state = useTwoFactorSettings(client, ref(true));
    expect(state.isTwoFactorEnabled.value).toBe(true);
    state.showDisable.value = true;
    state.disablePassword.value = "StrongPass1!";
    await state.disable();
    expect(client.twoFactor.disable).toHaveBeenCalledWith({ password: "StrongPass1!" });
    expect(state.isTwoFactorEnabled.value).toBe(false);
    expect(state.showDisable.value).toBe(false);
    expect(state.success.value).toBe(true);
  });

  it("requires a password before contacting Better Auth", async () => {
    const client = makeClient();
    const state = useTwoFactorSettings(client, ref(false));
    await state.startSetup();
    expect(state.setupError.value).toBe("Enter your password to continue.");
    expect(client.twoFactor.enable).not.toHaveBeenCalled();

    const enabledState = useTwoFactorSettings(client, ref(true));
    await enabledState.disable();
    expect(enabledState.disableError.value).toBe("Enter your password to continue.");
    expect(client.twoFactor.disable).not.toHaveBeenCalled();
  });
});
