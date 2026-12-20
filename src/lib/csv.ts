/**
 * Layer: Core helper — CSV serialisation
 * Purpose: Serialises appointment export rows to an Excel-friendly CSV string.
 * Rules: pure/universal helper; no SQL, no React, no I/O; escapes cells to prevent formula injection.
 * Used by: the admin appointments export API route.
 */

// --- Cell encoding ---

// CSV serialisation for the appointment export.
//
// - UTF-8 BOM so Excel opens Swahili characters correctly
// - RFC 4180 quoting (quotes doubled, fields with , " newline wrapped)
// - cells starting with = + - @ tab CR are prefixed with ' so spreadsheet
//   apps do not evaluate them as formulas (CSV injection guard)

// Encodes a single cell: prefixes formula-triggering characters with ' and
// applies RFC 4180 quoting when the value contains a comma, quote or newline.
function csvCell(value: string | number): string {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Builds a full CSV document: header row + data rows joined with CRLF, prefixed
 * with a UTF-8 BOM and terminated by a trailing CRLF for Excel compatibility.
 */
export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
