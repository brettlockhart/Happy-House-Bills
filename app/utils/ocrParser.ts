export interface OcrResult {
  store?: string;
  date?: string;
  total?: string;
  raw: string;
}

export function applyOcrToForm(
  ocrResult: OcrResult,
  form: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...form };

  if (ocrResult.total !== undefined) {
    const existingTotal = form.total as number | string | undefined;
    if (!existingTotal || existingTotal === 0 || existingTotal === "") {
      result.total = parseFloat(ocrResult.total);
    }
  }

  if (ocrResult.date !== undefined) {
    const existingDate = form.date as string | undefined;
    if (!existingDate || existingDate === "") {
      result.date = ocrResult.date;
    }
  }

  if (ocrResult.store !== undefined) {
    const existingStore = form.store as string | undefined;
    if (!existingStore || existingStore === "") {
      result.store = ocrResult.store;
    }
  }

   return result;
}

export function generateFingerprint(
  store?: string,
  date?: string,
  total?: number | string,
): string | undefined {
  if (!store && !date && !total) return undefined;
  const s = store ?? "";
  const d = date ?? "";
  const t = total !== undefined ? String(total) : "";
  return `${s}|${d}|${t}`;
}