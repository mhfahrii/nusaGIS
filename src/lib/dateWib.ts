/**
 * Format tanggal lokal Indonesia (WIB / Asia/Jakarta) dalam format ISO YYYY-MM-DD dan YYYY-MM.
 * Menghindari bug UTC (new Date().toISOString()) yang mundur 1 hari pada pukul 00:00-06:59 WIB.
 */
const wibDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTodayWib(date: Date = new Date()): string {
  return wibDateFormatter.format(date);
}

export function getMonthWib(date: Date = new Date()): string {
  return wibDateFormatter.format(date).slice(0, 7);
}
