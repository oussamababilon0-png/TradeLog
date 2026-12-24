export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}_${Date.now().toString(36)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

export function formatCurrency(
  value: number | null | undefined,
  currency: 'USD' | 'EUR' = 'USD',
  options?: { signed?: boolean; compact?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = options?.signed ? (value > 0 ? '+' : value < 0 ? '-' : '') : value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const symbol = currency === 'EUR' ? '€' : '$';

  if (options?.compact && abs >= 1000) {
    const k = abs / 1000;
    const formatted = k >= 10 ? k.toFixed(1).replace(/\.0$/, '') : k.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}${symbol}${formatted}k`;
  }

  const decimals = options?.decimals ?? (abs % 1 === 0 ? 0 : 2);
  const num = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${symbol}${num}`;
}

export function formatR(
  value: number | null | undefined,
  options?: { signed?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const decimals = options?.decimals ?? (Math.abs(value) % 1 === 0 ? 1 : 2);
  const sign = options?.signed !== false ? (value > 0 ? '+' : value < 0 ? '-' : '') : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}R`;
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(decimals).replace(/\.0$/, '')}%`;
}

export function formatMetric(
  pnl: number | null | undefined,
  r: number | null | undefined,
  mode: 'pnl' | 'r',
  currency: 'USD' | 'EUR' = 'USD',
  compact = false
): string {
  if (mode === 'r') {
    if (r !== null && r !== undefined) return formatR(r);
    return pnl !== null && pnl !== undefined ? formatCurrency(pnl, currency, { signed: true, compact }) : '—';
  }
  if (pnl !== null && pnl !== undefined) return formatCurrency(pnl, currency, { signed: true, compact });
  return r !== null && r !== undefined ? formatR(r) : '—';
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatArabicDate(dateStr: string): string {
  const d = parseISODate(dateStr);
  return d.toLocaleDateString('ar-EG', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const d = parseISODate(dateStr);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function computePlannedRR(
  entry?: number | null,
  stopLoss?: number | null,
  takeProfit?: number | null
): number | null {
  if (
    entry === null ||
    entry === undefined ||
    stopLoss === null ||
    stopLoss === undefined ||
    takeProfit === null ||
    takeProfit === undefined
  ) {
    return null;
  }
  const risk = Math.abs(entry - stopLoss);
  if (risk === 0) return null;
  const reward = Math.abs(takeProfit - entry);
  return Number((reward / risk).toFixed(2));
}

export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
