export type CsvValue = string | number | boolean | Date | null | undefined | Record<string, unknown> | unknown[];

function cell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let str: string;
  if (value instanceof Date) str = value.toISOString();
  else if (typeof value === 'object') str = JSON.stringify(value);
  else str = String(value);
  if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

/** Build an RFC 4180 CSV document with CRLF row endings. */
export function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers.map((h) => cell(h)).join(','), ...rows.map((row) => row.map((v) => cell(v)).join(','))];
  return `${lines.join('\r\n')}\r\n`;
}
