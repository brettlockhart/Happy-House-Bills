export const DEFAULT_OCR_MONTHLY_LIMIT = 500;
export const OCR_ABUSE_THRESHOLD = 400;

export function currentMonthPrefix(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function effectiveMonthlyOcrLimit(
  override: { additionalScans: number; expiresAt?: number } | null | undefined,
  now = Date.now(),
): number {
  if (!override) return DEFAULT_OCR_MONTHLY_LIMIT;
  if (override.expiresAt !== undefined && override.expiresAt <= now) {
    return DEFAULT_OCR_MONTHLY_LIMIT;
  }
  return DEFAULT_OCR_MONTHLY_LIMIT + Math.max(0, override.additionalScans);
}
