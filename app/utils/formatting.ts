import { formatDatePreference } from "~/composables/useDateFormat";
import { formatCurrencyAmount } from "~/composables/useCurrency";

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num)) return formatCurrencyAmount(0);
  return formatCurrencyAmount(num);
}

export function formatDate(date: string | number): string {
  return formatDatePreference(date);
}

export function formatRelativeDate(date: string | number): string {
  const d = typeof date === "number" ? new Date(date) : new Date(date);
  if (isNaN(d.getTime())) return "Invalid date";

  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatDatePreference(d.toISOString());
}
