import { describe, it, expect, vi } from "vitest";
import { fetchExportData, getExportAccessError, requestExportCode, verifyExportCode } from "../../app/utils/exportFlow";

describe("data export flow guards", () => {
  it("requires a signed-in verified user", () => {
    expect(getExportAccessError({ isSignedIn: false, emailVerified: false })).toContain(
      "verify your email address",
    );
    expect(getExportAccessError({ isSignedIn: true, emailVerified: false })).toContain(
      "verify your email address",
    );
    expect(getExportAccessError({ isSignedIn: true, emailVerified: true })).toBeNull();
  });

  it("blocks unverified users from requesting a code before calling the action", async () => {
    const request = vi.fn();
    await expect(
      requestExportCode({ isSignedIn: true, emailVerified: false, request }),
    ).rejects.toThrow("Please verify your email address");
    expect(request).not.toHaveBeenCalled();
  });

  it("requests the export code with no session token payload", async () => {
    const request = vi.fn().mockResolvedValue(undefined);
    await requestExportCode({ isSignedIn: true, emailVerified: true, request });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith();
  });

  it("validates the code and blocks unverified users", async () => {
    const verify = vi.fn().mockResolvedValue(undefined);
    await expect(
      verifyExportCode({ isSignedIn: true, emailVerified: false, code: "123456", verify }),
    ).rejects.toThrow("Please verify your email address");
    await expect(
      verifyExportCode({ isSignedIn: true, emailVerified: true, code: "   ", verify }),
    ).rejects.toThrow("Please enter the verification code");
    expect(verify).not.toHaveBeenCalled();

    await verifyExportCode({ isSignedIn: true, emailVerified: true, code: " 123456 ", verify });
    expect(verify).toHaveBeenCalledWith("123456");
  });

  it("requires an unlocked export and verified identity before downloading", async () => {
    const exportData = vi.fn().mockResolvedValue({ expenses: [{ id: "e1" }], settlements: [] });
    await expect(
      fetchExportData({ isSignedIn: true, emailVerified: true, unlocked: false, exportData }),
    ).rejects.toThrow("Please verify your email to unlock exports");
    await expect(
      fetchExportData({ isSignedIn: true, emailVerified: false, unlocked: true, exportData }),
    ).rejects.toThrow("Please verify your email address");
    expect(exportData).not.toHaveBeenCalled();

    await expect(
      fetchExportData({ isSignedIn: true, emailVerified: true, unlocked: true, exportData }),
    ).resolves.toEqual({ expenses: [{ id: "e1" }], settlements: [] });
    expect(exportData).toHaveBeenCalledTimes(1);
  });
});
