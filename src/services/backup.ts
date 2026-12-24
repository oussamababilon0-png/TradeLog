import type { BackupPayload, TradeRepositoryState } from '../types/trade';
import { tradeRepository } from './storage';

const BACKUP_VERSION = 1;

export async function exportFullBackup(
  state: TradeRepositoryState,
  includeAttachments = true
): Promise<BackupPayload> {
  const attachments = includeAttachments ? await tradeRepository.getAllAttachments() : undefined;
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    markets: state.markets,
    strategies: state.strategies,
    trades: state.trades,
    dailyNotes: state.dailyNotes,
    attachments,
  };
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseAndValidateBackup(file: File): Promise<BackupPayload> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<BackupPayload>;
  if (!parsed || !Array.isArray(parsed.trades) || !parsed.settings) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
  }
  return {
    version: parsed.version ?? BACKUP_VERSION,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    settings: parsed.settings,
    markets: Array.isArray(parsed.markets) ? parsed.markets : [],
    strategies: Array.isArray(parsed.strategies) ? parsed.strategies : [],
    trades: parsed.trades,
    dailyNotes: parsed.dailyNotes ?? {},
    attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
  };
}
