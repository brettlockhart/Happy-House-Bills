import { describe, it, expect } from "vitest";
import { parseCsv, parseSplitwiseCsv, sanitizeCsvCell } from "../../app/utils/splitwiseImport";

describe("parseCsv", () => {
  it("parses a simple CSV with headers", () => {
    const csv = "Date,Description,Cost\n2025-01-15,Groceries,45.99\n2025-01-20,Gas,60.00";
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(["Date", "Description", "Cost"]);
    expect(rows[1]).toEqual(["2025-01-15", "Groceries", "45.99"]);
  });

  it("handles quoted fields with commas", () => {
    const csv = 'Date,Description,Cost\n2025-01-15,"Groceries, weekly",45.99';
    const rows = parseCsv(csv);
    expect(rows[1]).toEqual(["2025-01-15", "Groceries, weekly", "45.99"]);
  });

  it("handles escaped quotes inside quoted fields", () => {
    const csv = 'Date,Description,Cost\n2025-01-15,"Groceries ""quoted""",45.99';
    const rows = parseCsv(csv);
    expect(rows[1]).toEqual(["2025-01-15", 'Groceries "quoted"', "45.99"]);
  });

  it("handles empty lines", () => {
    const csv = "Date,Description\n2025-01-15,Groceries\n\n2025-01-20,Gas";
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(4);
  });

  it("handles CRLF line endings", () => {
    const csv = "Date,Description\r\n2025-01-15,Groceries\r\n";
    const rows = parseCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual(["2025-01-15", "Groceries"]);
  });
});

describe("parseSplitwiseCsv", () => {
  const SPLITWISE_SAMPLE = `Date,Description,Category,Cost,Currency,Paid by,Split %
2025-01-15,Weekly groceries,Groceries,87.50,AUD,alice@example.com,50
2025-01-20,Gas bill,Utilities,120.00,AUD,bob@example.com,50
2025-02-01,Dinner out,Dining,45.99,AUD,alice@example.com,60
2025-02-03,Movie tickets,Entertainment,30.00,AUD,bob@example.com,40`;

  it("parses a valid Splitwise export", () => {
    const result = parseSplitwiseCsv(SPLITWISE_SAMPLE);
    expect(result.rows).toHaveLength(4);
    expect(result.errors).toHaveLength(0);
    expect(result.currency).toBe("AUD");
    expect(result.categories).toContain("Groceries");
    expect(result.categories).toContain("Utilities");
    expect(result.categories).toContain("Dining");
    expect(result.categories).toContain("Entertainment");
  });

  it("parses dates correctly", () => {
    const result = parseSplitwiseCsv(SPLITWISE_SAMPLE);
    expect(result.rows[0]?.date).toBe("2025-01-15");
    expect(result.rows[1]?.date).toBe("2025-01-20");
  });

  it("parses amounts correctly", () => {
    const result = parseSplitwiseCsv(SPLITWISE_SAMPLE);
    expect(result.rows[0]?.cost).toBe(87.5);
    expect(result.rows[1]?.cost).toBe(120);
  });

  it("parses split percentages", () => {
    const result = parseSplitwiseCsv(SPLITWISE_SAMPLE);
    expect(result.rows[0]?.splitPercent).toBe(50);
    expect(result.rows[2]?.splitPercent).toBe(60);
  });

  it("handles US date format (MM/DD/YYYY)", () => {
    const csv = "Date,Description,Category,Cost,Currency\n01/15/2025,Groceries,Food,45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.date).toBe("2025-01-15");
  });

  it("handles EU date format (DD/MM/YYYY)", () => {
    const csv = "Date,Description,Category,Cost,Currency\n15/01/2025,Groceries,Food,45.99,EUR";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.date).toBe("2025-01-15");
  });

  it("handles 2-digit years", () => {
    const csv = "Date,Description,Category,Cost,Currency\n01/15/25,Groceries,Food,45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.date).toBe("2025-01-15");
  });

  it("handles currency symbols in amounts", () => {
    const csv = "Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,$45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.cost).toBe(45.99);
  });

  it("handles comma decimal separators", () => {
    const csv = "Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,\"45,99\",EUR";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.cost).toBe(45.99);
  });

  it("handles European format 1.234,56 (dot=thousands, comma=decimal)", () => {
    const csv = 'Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,"1.234,56",EUR';
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.cost).toBe(1234.56);
  });

  it("handles US format 1,234.56 (comma=thousands, dot=decimal)", () => {
    const csv = 'Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,"1,234.56",USD';
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.cost).toBe(1234.56);
  });

  it("collects errors for invalid rows", () => {
    const csv = "Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,45.99,USD\ninvalid-date,Groceries,Food,45.99,USD\n2025-02-01,Dinner,Dining,0,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
    expect(result.errors.some((e) => e.message.includes("date"))).toBe(true);
    expect(result.errors.some((e) => e.message.includes("amount"))).toBe(true);
  });

  it("skips empty rows", () => {
    const csv = "Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,45.99,USD\n,,,\n2025-02-01,Dinner,Dining,30.00,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(2);
  });

  it("returns error for empty file", () => {
    const result = parseSplitwiseCsv("");
    expect(result.rows).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toContain("empty");
  });

  it("returns error for no recognised headers", () => {
    const csv = "col1,col2,col3\nfoo,bar,baz\n";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(0);
    expect(result.errors[0]?.message).toContain("No recognised Splitwise headers");
  });

  it("handles missing optional columns", () => {
    const csv = "Date,Description,Cost\n2025-01-15,Groceries,45.99";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.category).toBe("Uncategorised");
  });

  it("defaults splitPercent to null when not provided", () => {
    const csv = "Date,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.splitPercent).toBeNull();
  });

  it("handles alternative header names (paid_by, percent)", () => {
    const csv = "Date,Description,Category,Cost,Currency,paid_by,percent\n2025-01-15,Groceries,Food,45.99,USD,alice,50";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.paidBy).toBe("alice");
    expect(result.rows[0]?.splitPercent).toBe(50);
  });

  it("treats ambiguous DD/MM vs MM/DD (both <= 12) as day-first (EU convention)", () => {
    const csv = "Date,Description,Category,Cost,Currency\n05/06/2025,Groceries,Food,45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.date).toBe("2025-06-05");
  });

  it("rejects splitPercent out of range (>100) silently drops to null", () => {
    const csv = "Date,Description,Category,Cost,Currency,Split %\n2025-01-15,Groceries,Food,45.99,USD,150";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows[0]?.splitPercent).toBeNull();
  });

  it("handles BOM-prefixed CSV headers", () => {
    const csv = "\uFEFFDate,Description,Category,Cost,Currency\n2025-01-15,Groceries,Food,45.99,USD";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.date).toBe("2025-01-15");
  });

  it("handles header-only CSV with no data rows", () => {
    const csv = "Date,Description,Category,Cost,Currency\n";
    const result = parseSplitwiseCsv(csv);
    expect(result.rows).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });
});

describe("sanitizeCsvCell — CSV formula-injection mitigation (B2)", () => {
  it("prefixes leading = with single quote and escapes quotes", () => {
    expect(sanitizeCsvCell("=HYPERLINK(\"http://evil\",\"click\")")).toBe("'=HYPERLINK(\"\"http://evil\"\",\"\"click\"\")");
  });

  it("prefixes leading + with single quote", () => {
    expect(sanitizeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
  });

  it("prefixes leading - with single quote", () => {
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
  });

  it("prefixes leading @ with single quote", () => {
    expect(sanitizeCsvCell("@SUM(A1:A10)")).toBe("'@SUM(A1:A10)");
  });

  it("prefixes leading tab with single quote", () => {
    expect(sanitizeCsvCell("\tSUM(A1)")).toBe("'\tSUM(A1)");
  });

  it("prefixes leading carriage return with single quote", () => {
    expect(sanitizeCsvCell("\rSUM(A1)")).toBe("'\rSUM(A1)");
  });

  it("escapes double quotes by doubling them", () => {
    expect(sanitizeCsvCell('hello "world"')).toBe('hello ""world""');
  });

  it("does not modify safe values", () => {
    expect(sanitizeCsvCell("Groceries")).toBe("Groceries");
    expect(sanitizeCsvCell("45.99")).toBe("45.99");
    expect(sanitizeCsvCell("2025-01-15")).toBe("2025-01-15");
  });

  it("handles null and undefined", () => {
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
  });

  it("handles numbers", () => {
    expect(sanitizeCsvCell(45.99)).toBe("45.99");
    expect(sanitizeCsvCell(0)).toBe("0");
  });
});