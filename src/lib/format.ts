const UNITS = ['B', 'KB', 'MB', 'GB'];

/** 1536 → «1.5 KB». Base 1024, como los exploradores de archivos. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')} ${UNITS[unit]}`;
}

/** Cantidades grandes legibles: 1234 → «1,234», 1_250_000 → «1.25 M». */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')} M`;
  return Math.round(n).toLocaleString('en-US');
}

/** Medidas en metros con la unidad más cómoda: 0.012 → «1.2 cm», 1520 → «1.52 km». */
export function formatLength(meters: number): string {
  const abs = Math.abs(meters);
  const fmt = (v: number, u: string) => `${Number(v.toPrecision(3))} ${u}`;
  if (abs === 0) return '0 m';
  if (abs < 0.01) return fmt(meters * 1000, 'mm');
  if (abs < 1) return fmt(meters * 100, 'cm');
  if (abs < 1000) return fmt(meters, 'm');
  return fmt(meters / 1000, 'km');
}
