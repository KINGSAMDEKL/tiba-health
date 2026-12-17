// CSV serialisation for the appointment export.
//
// - UTF-8 BOM so Excel opens Swahili characters correctly
// - RFC 4180 quoting (quotes doubled, fields with , " newline wrapped)
// - cells starting with = + - @ tab CR are prefixed with ' so spreadsheet
//   apps do not evaluate them as formulas (CSV injection guard)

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

export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
