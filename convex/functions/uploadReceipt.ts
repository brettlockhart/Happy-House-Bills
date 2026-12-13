"use node";

import { action } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_DIMENSION = 5000;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

type AllowedType = (typeof ALLOWED_TYPES)[number];

function hasExifInPng(buffer: Uint8Array): boolean {
  if (buffer.length < 8) return false;
  if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) return false;
  let i = 8;
  while (i + 8 <= buffer.length) {
    const dv = new DataView(buffer.buffer, buffer.byteOffset + i, 8);
    const length = dv.getUint32(0, false);
    const type = String.fromCharCode(buffer[i + 4]!, buffer[i + 5]!, buffer[i + 6]!, buffer[i + 7]!);
    if (type === "eXIf") return true;
    i += 12 + length;
  }
  return false;
}

function hasExifInWebp(buffer: Uint8Array): boolean {
  if (buffer.length < 12) return false;
  if (buffer[0] !== 0x52 || buffer[1] !== 0x49 || buffer[2] !== 0x46 || buffer[3] !== 0x46) return false;
  if (buffer[8] !== 0x57 || buffer[9] !== 0x45 || buffer[10] !== 0x42 || buffer[11] !== 0x50) return false;
  let i = 12;
  while (i + 8 <= buffer.length) {
    const dv = new DataView(buffer.buffer, buffer.byteOffset + i, 8);
    const chunkSize = dv.getUint32(4, true);
    const tag = String.fromCharCode(buffer[i]!, buffer[i + 1]!, buffer[i + 2]!, buffer[i + 3]!);
    if (tag === "EXIF") return true;
    i += 8 + chunkSize + (chunkSize & 1);
  }
  return false;
}

function getExtension(mimeType: string): string {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/heic":
      return "heic";
    case "image/webp":
      return "webp";
    default:
      return "jpg";
  }
}

function detectMimeType(buffer: Uint8Array): string | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x00 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70 &&
    buffer[8] === 0x68 &&
    buffer[9] === 0x65 &&
    buffer[10] === 0x69 &&
    buffer[11] === 0x63
  ) {
    return "image/heic";
  }

  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function getImageDimensions(buffer: Uint8Array): { width: number; height: number } | null {
  if (buffer.length < 2) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return parseJpegDimensions(buffer);
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return parsePngDimensions(buffer);
  }

  return null;
}

function parseJpegDimensions(buffer: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i < buffer.length - 8) {
    if (buffer[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buffer[i + 1];
    if (marker === undefined) break;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) {
      i += 2;
      continue;
    }
    const b2 = buffer[i + 2];
    const b3 = buffer[i + 3];
    if (b2 === undefined || b3 === undefined) break;
    const length = (b2 << 8) | b3;
    if (marker === 0xc0 || marker === 0xc2) {
      const h1 = buffer[i + 5], h2 = buffer[i + 6], w1 = buffer[i + 7], w2 = buffer[i + 8];
      if (h1 === undefined || h2 === undefined || w1 === undefined || w2 === undefined) return null;
      return { width: (w1 << 8) | w2, height: (h1 << 8) | h2 };
    }
    i += length + 2;
  }
  return null;
}

function parsePngDimensions(buffer: Uint8Array): { width: number; height: number } | null {
  if (buffer.length < 24) return null;
  const dv = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const width = dv.getUint32(16, false);
  const height = dv.getUint32(20, false);
  return { width, height };
}

export function stripExifJpeg(buffer: Uint8Array): Uint8Array {
  const result: number[] = [0xff, 0xd8];
  let i = 2;
  while (i < buffer.length - 1) {
    const b0 = buffer[i];
    if (b0 === undefined) break;
    if (b0 !== 0xff) {
      i++;
      continue;
    }
    const marker = buffer[i + 1];
    if (marker === undefined) break;
    if (marker === 0xd9) {
      result.push(0xff, 0xd9);
      break;
    }
    if (marker === 0xda) {
      for (let j = i; j < buffer.length; j++) {
        const bj = buffer[j];
        if (bj !== undefined) result.push(bj);
      }
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      result.push(0xff, marker);
      i += 2;
      continue;
    }
    const b2 = buffer[i + 2];
    const b3 = buffer[i + 3];
    if (b2 === undefined || b3 === undefined) break;
    const length = (b2 << 8) | b3;
    if (marker === 0xe1) {
      i += length + 2;
      continue;
    }
    for (let j = i; j < i + length + 2 && j < buffer.length; j++) {
      const bj = buffer[j];
      if (bj !== undefined) result.push(bj);
    }
    i += length + 2;
  }
  return new Uint8Array(result);
}

export const uploadReceipt = action({
  args: {
    image: v.string(),
    contentType: v.string(),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await ctx.runQuery(internal.functions.receiptUpgrades.assertReceiptWrite, { orgId, userId, bypass: args.bypass });

    if (!ALLOWED_TYPES.includes(args.contentType as AllowedType)) {
      throw new Error("Invalid file type. Allowed: JPEG, PNG, WebP");
    }

    const buffer = Buffer.from(args.image, "base64");

    if (buffer.length > MAX_FILE_SIZE) {
      throw new Error("File too large. Maximum size is 5MB");
    }

    const uint8 = new Uint8Array(buffer);
    const detectedType = detectMimeType(uint8);

    if (!detectedType) {
      throw new Error("Unable to determine file type from magic bytes");
    }

    if (detectedType !== args.contentType) {
      throw new Error(
        `Content-Type mismatch: declared ${args.contentType} but file signature is ${detectedType}`,
      );
    }

    const dimensions = getImageDimensions(uint8);

    if (dimensions) {
      if (dimensions.width > MAX_DIMENSION || dimensions.height > MAX_DIMENSION) {
        throw new Error(
          `Image exceeds maximum dimensions of ${MAX_DIMENSION}x${MAX_DIMENSION}`,
        );
      }
    }

    let cleaned: Uint8Array;
    if (args.contentType === "image/jpeg") {
      cleaned = stripExifJpeg(uint8);
    } else {
      if (hasExifInPng(uint8) || hasExifInWebp(uint8)) {
        throw new Error("EXIF metadata detected. Please re-upload after the image has been processed in the app.");
      }
      cleaned = uint8;
    }
    const sizeBytes = cleaned.length;

    const usage = await ctx.runQuery(internal.functions.receiptUpgrades.getStorageUsageBytes, { orgId });
    if (usage.usedBytes + sizeBytes > usage.quotaBytes) {
      throw new Error("Storage limit reached. Download or delete receipts to free space, or upgrade your plan.");
    }

    const extension = getExtension(args.contentType);
    const filename = `receipt-${orgId}-${crypto.randomUUID()}.${extension}`;

    const storageId = await ctx.storage.store(
      new File([new Uint8Array(cleaned) as BlobPart], filename, { type: args.contentType }),
    );

    try {
      await ctx.runMutation(internal.functions.receiptUpgrades.recordReceiptUpload, {
        storageId,
        orgId,
        uploadedBy: userId,
        sizeBytes,
      });
    } catch (error) {
      // Never leave an unowned/orphaned blob if the ownership record cannot be written.
      await ctx.storage.delete(storageId);
      throw error;
    }

    return {
      storageId,
      uploadBy: userId,
      orgId,
      width: dimensions ? dimensions.width : 0,
      height: dimensions ? dimensions.height : 0,
      size: cleaned.length,
      uploadAt: Date.now(),
    };
  },
});
