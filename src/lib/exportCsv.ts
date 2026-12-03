import { getTodayWib } from '@/lib/dateWib';

/**
 * Export array of objects to UTF-8 BOM CSV file (opens cleanly in Microsoft Excel).
 */
export function exportRowsToCsv(
  filenameBase: string,
  headers: { key: string; label: string }[],
  rows: Record<string, unknown>[]
): void {
  if (typeof window === 'undefined' || rows.length === 0) return;

  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = String(val).replace(/\r?\n/g, ' ');
    if (/[",;\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    headers.map((h) => escapeCell(h.label)).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h.key])).join(',')),
  ];

  // UTF-8 BOM agar Excel langsung membaca karakter Indonesia & kolom dengan benar
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = getTodayWib();
  const safeName = filenameBase.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
