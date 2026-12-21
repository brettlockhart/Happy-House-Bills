export function formatCurrency(amount: number): string {
  return `$${Number(amount).toFixed(2)}`;
}

export function formatRelativeDate(_value?: string | number): string {
  return "This month";
}

export function formatDate(_value?: string | number): string {
  return "1 Dec";
}
