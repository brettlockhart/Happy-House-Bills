import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  action: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
  query: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
  mutation: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
  internalAction: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
  internalMutation: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
  internalQuery: (c: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...c, handler: c.handler.bind(c) }),
}));

vi.mock("convex/values", () => ({
  v: {
    object: () => ({ _isValidator: true }),
    string: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    union: () => ({ _isValidator: true }),
    literal: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
    null: () => ({ _isValidator: true }),
    any: () => ({ _isValidator: true }),
  },
}));

const mockRequireAuthenticatedUser = vi.fn();
const mockRequireAuthenticatedOrg = vi.fn();
const mockRequireAuthenticatedOrgFor = vi.fn();
const mockAssertOrgAdminAccess = vi.fn();

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedUser: mockRequireAuthenticatedUser,
  requireAuthenticatedOrg: mockRequireAuthenticatedOrg,
  requireAuthenticatedOrgFor: mockRequireAuthenticatedOrgFor,
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: { functions: { orgs: {}, expenses: {}, receiptUpgrades: {}, retention: {} } },
}));

vi.mock("../../convex/betterAuth", () => ({
  authComponent: { getAnyUserById: vi.fn().mockResolvedValue(null) },
}));

vi.mock("../../convex/functions/email", () => ({ renderInviteEmail: vi.fn(), renderStorageWarningEmail: vi.fn(), sendEmail: vi.fn(), checkSensitiveOpRateLimit: vi.fn() }));
vi.mock("../../convex/functions/clerk", () => ({ clerkRequest: vi.fn(), isClerkConfigured: vi.fn() }));
vi.mock("../../convex/functions/shared_constants", () => ({
  ROLES: { ADMIN: "admin", MEMBER: "member", VIEWER: "viewer" },
  INVITE_TOKEN_TTL_MS: 604800000,
  RETENTION_DAYS: 90,
  STORAGE_QUOTA_PAYING_BYTES: 1073741824,
  STORAGE_QUOTA_PRO_BYTES: 10737418240,
  STORAGE_WARNING_THRESHOLDS: [0.8, 0.95],
  checkPermission: vi.fn(),
}));
vi.mock("../../convex/functions/permissions", () => ({ assertOrgAdminAccess: mockAssertOrgAdminAccess, assertOrgWriteAccess: vi.fn() }));
vi.mock("../../convex/functions/categories", () => ({ seedDefaultCategories: vi.fn() }));
vi.mock("../../convex/functions/directory", () => ({ displayNameForUserId: vi.fn() }));

const { getStorageUsage, deleteReceiptFromStorage } = await import("../../convex/functions/orgs");
const { uploadReceipt } = await import("../../convex/functions/uploadReceipt");
const { downloadAllReceiptUrls } = await import("../../convex/functions/expenses");
const { getStorageUsageBytes, recordReceiptUpload } = await import("../../convex/functions/receiptUpgrades");
const { purgeExpiredExpenses } = await import("../../convex/functions/retention");

function makeValidWebPBytes(): Uint8Array {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c,
    0x0a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
}

function makeWebPWithExif(): Uint8Array {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50,
    0x45, 0x58, 0x49, 0x46, 0x04, 0x00, 0x00, 0x00,
    0x01, 0x02, 0x03, 0x04,
    0x56, 0x50, 0x38, 0x4c, 0x0a, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ]);
}

function makePngWithExif(): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes[0] = 0x89; bytes[1] = 0x50; bytes[2] = 0x4e; bytes[3] = 0x47;
  bytes[4] = 0x0d; bytes[5] = 0x0a; bytes[6] = 0x1a; bytes[7] = 0x0a;
  bytes[8] = 0x00; bytes[9] = 0x00; bytes[10] = 0x00; bytes[11] = 0x04;
  bytes[12] = 0x65; bytes[13] = 0x58; bytes[14] = 0x49; bytes[15] = 0x66;
  return bytes;
}

function makeUploadCtx(orgId: string, usageResult: { usedBytes: number; quotaBytes: number }, recordFails?: boolean) {
  const storageStore = vi.fn().mockResolvedValue("storage-id-new");
  const storageDelete = vi.fn().mockResolvedValue(undefined);
  return {
    storage: {
      store: storageStore,
      delete: storageDelete,
    },
    runQuery: vi.fn().mockImplementation((_ref: unknown, _args: unknown) => {
      return Promise.resolve(usageResult);
    }),
    runMutation: vi.fn().mockImplementation((_ref: unknown, _args: unknown) => {
      if (recordFails) return Promise.reject(new Error("record failed"));
      return Promise.resolve();
    }),
    auth: { getUserIdentity: vi.fn().mockResolvedValue({ subject: CALLER_USER }) },
  };
}

const CALLER_USER = "user-caller-1";
const CALLER_ORG = "org-doc-1";

function makeCtx(org: unknown, uploads: unknown[], expense: unknown) {
  const patch = vi.fn().mockResolvedValue(undefined);
  const storageDelete = vi.fn().mockResolvedValue(undefined);
  const storageGetUrl = vi.fn().mockImplementation((id: string) => Promise.resolve(`https://r2.example.com/${id}`));
  const dbDelete = vi.fn().mockResolvedValue(undefined);
  const mockQ = {
    eq: vi.fn().mockReturnThis(),
    field: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
  };
  const filterWasCalled = { value: false };
  return {
    db: {
      patch,
      get: vi.fn().mockResolvedValue(expense),
      delete: dbDelete,
      query: vi.fn().mockImplementation((table: string) => {
        if (table === "receiptUploads") {
          return {
            withIndex: vi.fn().mockImplementation((_name: string, cb: (q: typeof mockQ) => void) => {
              if (cb) cb(mockQ);
              if (_name === "by_storageId") {
                return { first: vi.fn().mockResolvedValue(uploads[0] ?? null) };
              }
              const activeUploads = uploads.filter((u: unknown) => (u as { deletingAt?: number }).deletingAt === undefined);
              return {
                filter: vi.fn().mockImplementation((fcb: (q: typeof mockQ) => void) => {
                  filterWasCalled.value = true;
                  if (fcb) fcb(mockQ);
                  return { collect: vi.fn().mockResolvedValue(activeUploads), first: vi.fn().mockResolvedValue(activeUploads[0] ?? null) };
                }),
                first: vi.fn().mockResolvedValue(activeUploads[0] ?? null),
                collect: vi.fn().mockResolvedValue(activeUploads),
              };
            }),
          };
        }
        if (table === "expenses") {
          const expenses = expense ? [expense] : [];
          return {
            withIndex: vi.fn().mockImplementation((_name: string, cb: (q: typeof mockQ) => void) => {
              if (cb) cb(mockQ);
              return {
                filter: vi.fn().mockImplementation((fcb: (q: typeof mockQ) => void) => {
                  if (fcb) fcb(mockQ);
                  return { collect: vi.fn().mockResolvedValue(expenses) };
                }),
                collect: vi.fn().mockResolvedValue(expenses),
              };
            }),
          };
        }
        if (table === "settlements") {
          return {
            withIndex: vi.fn().mockImplementation((_name: string, cb: (q: typeof mockQ) => void) => {
              if (cb) cb(mockQ);
              return {
                filter: vi.fn().mockImplementation((fcb: (q: typeof mockQ) => void) => {
                  if (fcb) fcb(mockQ);
                  return { collect: vi.fn().mockResolvedValue([]) };
                }),
                collect: vi.fn().mockResolvedValue([]),
              };
            }),
          };
        }
        if (table === "orgs") {
          return {
            filter: vi.fn().mockReturnValue({
              first: vi.fn().mockResolvedValue(org),
            }),
            withIndex: vi.fn().mockReturnValue({
              first: vi.fn().mockResolvedValue(org),
            }),
          };
        }
        return { withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }) };
      }),
    },
    storage: { delete: storageDelete, getUrl: storageGetUrl },
    auth: { getUserIdentity: vi.fn().mockResolvedValue({ subject: CALLER_USER }) },
    _filterWasCalled: filterWasCalled,
  };
}

describe("D31 Security: Receipt Storage Quota — SC-1 through SC-9", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
    mockAssertOrgAdminAccess.mockResolvedValue(undefined);
  });

  it("SC-1: getStorageUsage is org-scoped — requireAuthenticatedOrgFor is called with the client orgId (server-side)", async () => {
    const ctx = makeCtx({ slug: CALLER_ORG, storageQuotaBytes: 1073741824 }, [], null);
    await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(mockRequireAuthenticatedOrgFor).toHaveBeenCalledWith(ctx, CALLER_ORG, undefined);
  });

  it("SC-1: getStorageUsage returns usedBytes, quotaBytes, percent", async () => {
    const org = { slug: CALLER_ORG, storageQuotaBytes: 1073741824 };
    const uploads = [{ sizeBytes: 536870912, deletingAt: undefined }];
    const ctx = makeCtx(org, uploads, null);
    const result = await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(result).toEqual({ usedBytes: 536870912, quotaBytes: 1073741824, percent: 50 });
  });

  it("SC-1: getStorageUsage excludes soft-deleted uploads from usedBytes — filter callback invoked", async () => {
    const org = { slug: CALLER_ORG, storageQuotaBytes: 1073741824 };
    const uploads = [{ sizeBytes: 100, deletingAt: Date.now() }];
    const ctx = makeCtx(org, uploads, null);
    const result = await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(result.usedBytes).toBe(0);
    expect((ctx as unknown as { _filterWasCalled: { value: boolean } })._filterWasCalled.value).toBe(true);
  });

  it("SC-1: getStorageUsage returns zeros when orgId is empty (no auth call)", async () => {
    const ctx = makeCtx(null, [], null);
    const result = await getStorageUsage.handler(ctx, { orgId: "" });
    expect(result).toEqual({ usedBytes: 0, quotaBytes: 0, percent: 0 });
    expect(mockRequireAuthenticatedOrgFor).not.toHaveBeenCalled();
  });

  it("SC-3: getStorageUsage uses org.storageQuotaBytes (not a client-supplied value)", async () => {
    const org = { slug: CALLER_ORG, storageQuotaBytes: 536870912 };
    const ctx = makeCtx(org, [], null);
    const result = await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(result.quotaBytes).toBe(536870912);
  });

  it("SC-5: getStorageUsage defaults to STORAGE_QUOTA_PAYING_BYTES when org has no storageQuotaBytes", async () => {
    const org = { slug: CALLER_ORG };
    const ctx = makeCtx(org, [], null);
    const result = await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(result.quotaBytes).toBe(1073741824);
  });

  it("SC-9: deleteReceiptFromStorage is admin-gated — assertOrgAdminAccess is called", async () => {
    const expense = { _id: "exp-1", orgId: CALLER_ORG, receiptImageId: "storage-1" };
    const uploads = [{ _id: "upload-1", storageId: "storage-1", orgId: CALLER_ORG, deletingAt: undefined }];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, expense);
    await deleteReceiptFromStorage.handler(ctx, { orgId: CALLER_ORG, expenseId: "exp-1" as never });
    expect(mockAssertOrgAdminAccess).toHaveBeenCalled();
  });

  it("SC-9: deleteReceiptFromStorage deletes the R2 object inline — ctx.storage.delete is called", async () => {
    const expense = { _id: "exp-1", orgId: CALLER_ORG, receiptImageId: "storage-1" };
    const uploads = [{ _id: "upload-1", storageId: "storage-1", orgId: CALLER_ORG, deletingAt: undefined }];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, expense);
    await deleteReceiptFromStorage.handler(ctx, { orgId: CALLER_ORG, expenseId: "exp-1" as never });
    expect(ctx.storage.delete).toHaveBeenCalledWith("storage-1");
  });

  it("SC-9: deleteReceiptFromStorage clears receiptImageId on the expense and marks deletingAt on the upload", async () => {
    const expense = { _id: "exp-1", orgId: CALLER_ORG, receiptImageId: "storage-1" };
    const uploads = [{ _id: "upload-1", storageId: "storage-1", orgId: CALLER_ORG, deletingAt: undefined }];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, expense);
    await deleteReceiptFromStorage.handler(ctx, { orgId: CALLER_ORG, expenseId: "exp-1" as never });
    const patchCalls = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls;
    const uploadPatch = patchCalls.find((c: unknown[]) => c[0] === "upload-1");
    expect(uploadPatch).toBeDefined();
    expect(uploadPatch![1]).toHaveProperty("deletingAt");
    const expensePatch = patchCalls.find((c: unknown[]) => c[0] === "exp-1");
    expect(expensePatch).toBeDefined();
    expect(expensePatch![1]).toHaveProperty("receiptImageId", undefined);
  });

  it("SC-9: deleteReceiptFromStorage rejects when expense is not in the org", async () => {
    const expense = { _id: "exp-1", orgId: "other-org", receiptImageId: "storage-1" };
    const ctx = makeCtx({ slug: CALLER_ORG }, [], expense);
    await expect(
      deleteReceiptFromStorage.handler(ctx, { orgId: CALLER_ORG, expenseId: "exp-1" as never }),
    ).rejects.toThrow("Expense not found in this organisation");
  });
});

describe("D31 Security: Upload quota gate (SC-1, SC-2, SC-10, SC-11)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("SC-1: uploadReceipt throws when quota would be exceeded (server-side check)", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 1073741824, quotaBytes: 1073741824 });
    const webpBase64 = Buffer.from(makeValidWebPBytes()).toString("base64");
    await expect(
      uploadReceipt.handler(ctx, { image: webpBase64, contentType: "image/webp" }),
    ).rejects.toThrow("Storage limit reached");
  });

  it("SC-1: uploadReceipt does not throw when quota is sufficient", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 0, quotaBytes: 1073741824 });
    const webpBase64 = Buffer.from(makeValidWebPBytes()).toString("base64");
    const result = await uploadReceipt.handler(ctx, { image: webpBase64, contentType: "image/webp" });
    expect(result).toHaveProperty("storageId");
  });

  it("SC-10: uploadReceipt rejects WebP with EXIF metadata", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 0, quotaBytes: 1073741824 });
    const webpExifBase64 = Buffer.from(makeWebPWithExif()).toString("base64");
    await expect(
      uploadReceipt.handler(ctx, { image: webpExifBase64, contentType: "image/webp" }),
    ).rejects.toThrow("EXIF metadata detected");
  });

  it("SC-10: uploadReceipt rejects PNG with EXIF metadata", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 0, quotaBytes: 1073741824 });
    const pngExifBase64 = Buffer.from(makePngWithExif()).toString("base64");
    await expect(
      uploadReceipt.handler(ctx, { image: pngExifBase64, contentType: "image/png" }),
    ).rejects.toThrow("EXIF metadata detected");
  });

  it("SC-11: uploadReceipt accepts image/webp content type", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 0, quotaBytes: 1073741824 });
    const webpBase64 = Buffer.from(makeValidWebPBytes()).toString("base64");
    const result = await uploadReceipt.handler(ctx, { image: webpBase64, contentType: "image/webp" });
    expect(result).toHaveProperty("storageId");
    expect(result).toHaveProperty("size");
  });

  it("SC-2: uploadReceipt cleans up orphaned blob if recordReceiptUpload fails", async () => {
    const ctx = makeUploadCtx(CALLER_ORG, { usedBytes: 0, quotaBytes: 1073741824 }, true);
    const webpBase64 = Buffer.from(makeValidWebPBytes()).toString("base64");
    await expect(
      uploadReceipt.handler(ctx, { image: webpBase64, contentType: "image/webp" }),
    ).rejects.toThrow("record failed");
    expect(ctx.storage.delete).toHaveBeenCalledWith("storage-id-new");
  });
});

describe("D31 Security: downloadAllReceiptUrls (SC-7)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("SC-7: downloadAllReceiptUrls is org-scoped — requireAuthenticatedOrgFor is called", async () => {
    const orgUploads = [
      { storageId: "s1", orgId: CALLER_ORG, deletingAt: undefined },
      { storageId: "s2", orgId: CALLER_ORG, deletingAt: undefined },
    ];
    const ctx = makeCtx({ slug: CALLER_ORG }, orgUploads, null);
    await downloadAllReceiptUrls.handler(ctx, { orgId: CALLER_ORG });
    expect(mockRequireAuthenticatedOrgFor).toHaveBeenCalledWith(ctx, CALLER_ORG, undefined);
  });

  it("SC-7: downloadAllReceiptUrls excludes soft-deleted uploads — filter callback invoked", async () => {
    const uploads = [
      { storageId: "s1", orgId: CALLER_ORG, deletingAt: undefined },
      { storageId: "s2", orgId: CALLER_ORG, deletingAt: Date.now() },
    ];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, null);
    const result = await downloadAllReceiptUrls.handler(ctx, { orgId: CALLER_ORG });
    expect(result).toHaveLength(1);
    expect((ctx as unknown as { _filterWasCalled: { value: boolean } })._filterWasCalled.value).toBe(true);
  });
});

describe("D31 Security: getStorageUsageBytes and recordReceiptUpload", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("getStorageUsageBytes computes usedBytes from non-deleted uploads and defaults quota — filter callback invoked", async () => {
    const uploads = [
      { sizeBytes: 100, deletingAt: undefined },
      { sizeBytes: 200, deletingAt: Date.now() },
    ];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, null);
    const result = await getStorageUsageBytes.handler(ctx, { orgId: CALLER_ORG });
    expect(result.usedBytes).toBe(100);
    expect(result.quotaBytes).toBe(1073741824);
    expect((ctx as unknown as { _filterWasCalled: { value: boolean } })._filterWasCalled.value).toBe(true);
  });

  it("recordReceiptUpload inserts with sizeBytes and createdAt", async () => {
    const insert = vi.fn().mockResolvedValue("row-1");
    const ctx = { db: { insert } };
    await recordReceiptUpload.handler(ctx as never, {
      storageId: "s1" as never,
      orgId: CALLER_ORG,
      uploadedBy: CALLER_USER,
      sizeBytes: 5000,
    });
    expect(insert).toHaveBeenCalledWith("receiptUploads", expect.objectContaining({
      storageId: "s1",
      orgId: CALLER_ORG,
      uploadedBy: CALLER_USER,
      sizeBytes: 5000,
      createdAt: expect.any(Number),
    }));
  });
});

describe("D31 Security: Corrected SC-6 label", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("SC-6: getStorageUsage uses requireAuthenticatedOrgFor (not requireAuthenticatedOrg) — membership verified server-side", async () => {
    const ctx = makeCtx({ slug: CALLER_ORG, storageQuotaBytes: 1073741824 }, [], null);
    await getStorageUsage.handler(ctx, { orgId: CALLER_ORG });
    expect(mockRequireAuthenticatedOrgFor).toHaveBeenCalledWith(ctx, CALLER_ORG, undefined);
  });
});

describe("D31 Security: purgeExpiredExpenses cleans up receiptUploads (SC-13)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("SC-13: purgeExpiredExpenses deletes receiptUploads rows for purged expenses", async () => {
    const expiredExpense = {
      _id: "exp-1",
      orgId: CALLER_ORG,
      receiptImageId: "storage-1",
      deletedAt: Date.now() - 91 * 24 * 60 * 60 * 1000,
    };
    const uploads = [{ _id: "upload-1", storageId: "storage-1", orgId: CALLER_ORG, deletingAt: undefined }];
    const ctx = makeCtx({ slug: CALLER_ORG }, uploads, expiredExpense);
    await purgeExpiredExpenses.handler(ctx, { orgId: CALLER_ORG });
    const deleteCalls = (ctx.db.delete as ReturnType<typeof vi.fn>).mock.calls;
    const uploadDeleted = deleteCalls.some((c: unknown[]) => c[0] === "upload-1");
    expect(uploadDeleted).toBe(true);
    const expenseDeleted = deleteCalls.some((c: unknown[]) => c[0] === "exp-1");
    expect(expenseDeleted).toBe(true);
  });
});