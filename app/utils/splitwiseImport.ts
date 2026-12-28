import { spellText } from "~/utils/spelling";
export interface SplitwiseRow {
  date: string;
  description: string;
  category: string;
  cost: number;
  currency: string;
  paidBy: string;
  splitPercent: number | null;
}

export interface ParsedImport {
  rows: SplitwiseRow[];
  errors: Array<{ row: number; message: string }>;
  currency: string | null;
  categories: string[];
}

const SPLITWISE_HEADERS = [
  "date", "description", "category", "cost", "currency",
  "paid by", "paid_by", "payer", "split", "split %", "percent",
];

function normaliseHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[_-]/g, " ");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += char ?? "";
      i++;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (char === ",") {
      current.push(field);
      field = "";
      i++;
      continue;
    }

    if (char === "\n") {
      current.push(field);
      rows.push(current);
      current = [];
      field = "";
      i++;
      continue;
    }

    if (char === "\r") {
      i++;
      continue;
    }

    field += char ?? "";
    i++;
  }

  if (field.length > 0 || current.length > 0) {
    current.push(field);
    rows.push(current);
  }

  return rows;
}

function parseDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const slashMatch = trimmed.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
  if (slashMatch) {
    const [, a, b, yRaw] = slashMatch;
    const year = yRaw!.length === 2 ? `20${yRaw}` : yRaw;
    const first = Number(a);
    const second = Number(b);
    let month: string;
    let day: string;
    if (first > 12) {
      day = a!.padStart(2, "0");
      month = b!.padStart(2, "0");
    } else if (second > 12) {
      month = a!.padStart(2, "0");
      day = b!.padStart(2, "0");
    } else {
      day = a!.padStart(2, "0");
      month = b!.padStart(2, "0");
    }
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0] ?? null;
  }

  return null;
}

function parseAmount(raw: string): number | null {
  let trimmed = raw.trim().replace(/[$£€]/g, "");
  if (!trimmed) return null;
  trimmed = trimmed.replace(/\s/g, "");
  const lastComma = trimmed.lastIndexOf(",");
  const lastDot = trimmed.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      trimmed = trimmed.replace(/\./g, "").replace(",", ".");
    } else {
      trimmed = trimmed.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const afterComma = trimmed.slice(lastComma + 1);
    if (afterComma.length <= 2) {
      trimmed = trimmed.replace(",", ".");
    } else {
      trimmed = trimmed.replace(/,/g, "");
    }
  }
  const value = parseFloat(trimmed);
  if (Number.isNaN(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}

export function parseSplitwiseCsv(text: string): ParsedImport {
  const rawRows = parseCsv(text);
  const errors: Array<{ row: number; message: string }> = [];
  const rows: SplitwiseRow[] = [];

  if (rawRows.length === 0) {
    return { rows, errors: [{ row: 0, message: "File is empty" }], currency: null, categories: [] };
  }

  const headerRow = rawRows[0]!.map(normaliseHeader);
  const indices: Record<string, number> = {};

  for (let i = 0; i < headerRow.length; i++) {
    const header = headerRow[i]!;
    if (SPLITWISE_HEADERS.some((h) => h === header)) {
      if (header === "paid by" || header === "paid_by" || header === "payer") {
        if (indices.paidBy === undefined) indices.paidBy = i;
      } else if (header === "split" || header === "split %" || header === "percent") {
        if (indices.split === undefined) indices.split = i;
      } else {
        const key = header.replace(/\s+/g, "");
        if (indices[key] === undefined) indices[key] = i;
      }
    }
  }

  if (indices.date === undefined && indices.description === undefined && indices.cost === undefined) {
    return {
      rows,
      errors: [{ row: 0, message: spellText("No recognised Splitwise headers found. Expected columns like Date, Description, Cost, Category.") }],
      currency: null,
      categories: [],
    };
  }

  const dateIdx = indices.date ?? -1;
  const descIdx = indices.description ?? -1;
  const catIdx = indices.category ?? -1;
  const costIdx = indices.cost ?? -1;
  const currIdx = indices.currency ?? -1;
  const paidByIdx = indices.paidBy ?? -1;
  const splitIdx = indices.split ?? -1;

  const categories = new Set<string>();
  let currency: string | null = null;

  for (let r = 1; r < rawRows.length; r++) {
    const raw = rawRows[r]!;
    if (raw.every((f) => !f.trim())) continue;

    const dateRaw = dateIdx >= 0 ? raw[dateIdx] ?? "" : "";
    const descRaw = descIdx >= 0 ? raw[descIdx] ?? "" : "";
    const catRaw = catIdx >= 0 ? raw[catIdx] ?? "" : "";
    const costRaw = costIdx >= 0 ? raw[costIdx] ?? "" : "";
    const currRaw = currIdx >= 0 ? raw[currIdx] ?? "" : "";
    const paidByRaw = paidByIdx >= 0 ? raw[paidByIdx] ?? "" : "";
    const splitRaw = splitIdx >= 0 ? raw[splitIdx] ?? "" : "";

    const date = parseDate(dateRaw);
    if (!date) {
      errors.push({ row: r + 1, message: `Invalid or missing date: "${dateRaw}"` });
      continue;
    }

    const cost = parseAmount(costRaw);
    if (cost === null) {
      errors.push({ row: r + 1, message: `Invalid or missing amount: "${costRaw}"` });
      continue;
    }

    const description = descRaw.trim().slice(0, 2000);
    const category = catRaw.trim() || "Uncategorised";
    categories.add(category);

    if (currRaw.trim() && !currency) {
      currency = currRaw.trim().toUpperCase().slice(0, 3);
    }

    let splitPercent: number | null = null;
    if (splitRaw.trim()) {
      const parsed = parseFloat(splitRaw.replace(/[%\s]/g, ""));
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 100) {
        splitPercent = parsed;
      }
    }

    rows.push({
      date,
      description,
      category,
      cost,
      currency: currRaw.trim().toUpperCase().slice(0, 3) || currency || "USD",
      paidBy: paidByRaw.trim(),
      splitPercent,
    });
  }

  return {
    rows,
    errors,
    currency,
    categories: Array.from(categories).sort(),
  };
}

export interface ImportPreview {
  totalRows: number;
  validRows: number;
  errorCount: number;
  categories: string[];
  currency: string | null;
  previewRows: SplitwiseRow[];
}

export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str.replace(/"/g, '""');
}