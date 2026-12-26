export interface CsvUserRow {
  email: string;
  fullName?: string | null;
  firstName?: string | null;
  emailVerified?: boolean;
  has2FA?: boolean;
  isAdmin?: boolean;
  adminSource?: string | null;
  userStatus?: string;
  subscriptionStatus?: string;
  subscriptionEndsAt?: number | null;
  createdAt?: number;
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text =
    typeof value === "boolean"
      ? value
        ? "yes"
        : "no"
      : value instanceof Date
        ? value.toISOString()
        : String(value);
  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n\t]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const USER_CSV_HEADERS = [
  "email",
  "name",
  "emailVerified",
  "twoFactorEnabled",
  "appAdmin",
  "adminSource",
  "status",
  "subscriptionStatus",
  "subscriptionEndsAt",
  "createdAt",
];

export function buildUsersCsv(rows: CsvUserRow[]): string {
  const lines = [USER_CSV_HEADERS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.email,
        row.fullName || row.firstName || "",
        row.emailVerified === true,
        row.has2FA === true,
        row.isAdmin === true,
        row.adminSource ?? "",
        row.userStatus ?? "active",
        row.subscriptionStatus ?? "none",
        row.subscriptionEndsAt ? new Date(row.subscriptionEndsAt).toISOString() : "",
        row.createdAt ? new Date(row.createdAt).toISOString() : "",
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export interface AuditCsvRow {
  createdAt: number;
  adminEmail: string;
  action: string;
  targetEmail?: string | null;
  targetUserId?: string | null;
  summary: string;
  beforeState?: string | null;
  afterState?: string | null;
  outcome?: string | null;
}

export function buildAuditCsv(rows: AuditCsvRow[]): string {
  const lines = [
    "createdAt,adminEmail,action,targetEmail,targetUserId,summary,beforeState,afterState,outcome",
  ];
  for (const row of rows) {
    lines.push(
      [
        new Date(row.createdAt).toISOString(),
        row.adminEmail,
        row.action,
        row.targetEmail ?? "",
        row.targetUserId ?? "",
        row.summary,
        row.beforeState ?? "",
        row.afterState ?? "",
        row.outcome ?? "completed",
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function downloadCsv(filename: string, content: string): void {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return;
  }
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
