import { InquiryItem, QuantityUnit, RateSourceType } from '../types/domain';

export const KG_PER_QUINTAL = 100;
export const QUINTALS_PER_METRIC_TON = 10;
export const KG_PER_METRIC_TON = 1000;

export function toQuintals(quantity: number, unit: QuantityUnit): number {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  if (unit === 'kg') {
    return Number((safeQty / KG_PER_QUINTAL).toFixed(4));
  }
  if (unit === 'metric_ton') {
    return Number((safeQty * QUINTALS_PER_METRIC_TON).toFixed(4));
  }
  return Number(safeQty.toFixed(4));
}

export function ratePerKgFromQuintal(ratePerQuintal: number): number {
  const safeRate = Number.isFinite(ratePerQuintal) && ratePerQuintal > 0 ? ratePerQuintal : 0;
  return Number((safeRate / KG_PER_QUINTAL).toFixed(2));
}

export function calculateEstimatedValue(
  quantity: number,
  unit: QuantityUnit,
  ratePerQuintal: number
): { quantityInQuintals: number; estimatedValue: number } {
  const quantityInQuintals = toQuintals(quantity, unit);
  const safeRate = Number.isFinite(ratePerQuintal) && ratePerQuintal > 0 ? ratePerQuintal : 0;
  const estimatedValue = Math.round(quantityInQuintals * safeRate);
  return { quantityInQuintals, estimatedValue };
}

export function calculateCombinedInquiryTotal(items: InquiryItem[]): number {
  return Math.round(items.reduce((acc, item) => acc + (Number(item.estimatedValue) || 0), 0));
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumberIN(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatUnitLabel(unit: QuantityUnit): string {
  if (unit === 'kg') return 'Kg';
  if (unit === 'metric_ton') return 'MT';
  return 'Quintal';
}

export function formatSourceLabel(sourceType?: RateSourceType | string): string {
  if (sourceType === 'api_feed') return 'Government Mandi (Agmarknet)';
  if (sourceType === 'manual_entry') return 'Admin Entered';
  return 'Sample / Demo Reference';
}

export function formatFirestoreTime(value: unknown): string {
  if (!value) return '—';
  try {
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    const parsed = new Date(String(value));
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    // ignore malformed dates
  }
  return '—';
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 8) || 'AT';
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${cleanPrefix}-${ts}-${rand}`;
}

export function exportRowsToCSV(filename: string, headers: string[], rows: (string | number | undefined | null)[][]): void {
  const escapeCell = (cell: string | number | undefined | null): string => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
