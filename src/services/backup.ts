import type {
  AccountSettings,
  BackupPayload,
  BackupValidationResult,
  DailyJournalEntry,
  MarketDefinition,
  SafetySnapshot,
  StrategyDefinition,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';
import { tradeRepository } from './storage';
import { createId } from '../utils/format';

export const BACKUP_VERSION = 2;
const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024; // 50 MB safety cap

const VALID_MODES = new Set(['live', 'backtest']);
const VALID_DIRECTIONS = new Set(['long', 'short']);
const VALID_OUTCOMES = new Set(['win', 'loss', 'breakeven', 'pending']);
const VALID_SESSIONS = new Set(['asia', 'london', 'ny_am', 'ny_pm', 'off_session']);
const VALID_REVIEW_STATUS = new Set(['pending', 'reviewed']);
const VALID_ATTACHMENT_TAGS = new Set(['htf', 'ltf', 'before', 'after', 'markup']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export async function exportFullBackup(
  state: TradeRepositoryState,
  includeAttachments = true
): Promise<BackupPayload> {
  const attachments = includeAttachments ? await tradeRepository.getAllAttachments() : undefined;
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'TradeLog',
    settings: state.settings,
    markets: state.markets,
    strategies: state.strategies,
    trades: state.trades,
    dailyNotes: state.dailyNotes,
    attachments,
  };
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateBackupText(rawText: string): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawText || !rawText.trim()) {
    return {
      valid: false,
      errors: ['ملف النسخة الاحتياطية فارغ.'],
      warnings: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      valid: false,
      errors: [
        err instanceof Error
          ? `تنسيق JSON غير صالح: ${err.message}`
          : 'تنسيق الملف غير صالح ولا يمكن تحليله كملف JSON.',
      ],
      warnings: [],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      errors: ['بنية ملف النسخة الاحتياطية غير صالحة (الجذر يجب أن يكون كائناً).'],
      warnings: [],
    };
  }

  if (!Array.isArray(parsed.trades)) {
    errors.push('حقل الصفقات (trades) مفقود أو ليس قائمة.');
  }

  if (!isPlainObject(parsed.settings)) {
    errors.push('حقل الإعدادات (settings) مفقود أو غير صالح.');
  } else {
    const balance = parsed.settings.startingBalance;
    if (balance !== undefined && (typeof balance !== 'number' || !Number.isFinite(balance) || balance < 0)) {
      errors.push('قيمة رأس المال الابتدائي (startingBalance) في الإعدادات غير صالحة.');
    }
    const curr = parsed.settings.currency;
    if (curr !== undefined && curr !== 'USD' && curr !== 'EUR') {
      warnings.push(`عملة غير معروفة (${String(curr)}) سيتم استخدام USD كقيمة افتراضية.`);
    }
  }

  if (parsed.version !== undefined && (typeof parsed.version !== 'number' || parsed.version > BACKUP_VERSION)) {
    warnings.push(`إصدار النسخة (${String(parsed.version)}) أحدث من الإصدار الحالي (${BACKUP_VERSION}).`);
  }

  // Validate trades thoroughly
  const validTrades: Trade[] = [];
  const seenTradeIds = new Set<string>();
  if (Array.isArray(parsed.trades)) {
    for (let i = 0; i < parsed.trades.length; i++) {
      const t = parsed.trades[i];
      const prefix = `الصفقة رقم ${i + 1}`;
      if (!isPlainObject(t)) {
        errors.push(`${prefix}: بيانات الصفقة ليست كائناً صالحاً.`);
        continue;
      }
      if (typeof t.id !== 'string' || !t.id.trim()) {
        errors.push(`${prefix}: المعرف الفريد (id) مفقود.`);
        continue;
      }
      if (seenTradeIds.has(t.id)) {
        errors.push(`${prefix}: معرف الصفقة مكرر (${t.id}).`);
        continue;
      }
      seenTradeIds.add(t.id);

      if (typeof t.date !== 'string' || !ISO_DATE_RE.test(t.date)) {
        errors.push(`${prefix} (${t.id}): تاريخ غير صالح (المتوقع YYYY-MM-DD).`);
        continue;
      }
      if (!VALID_MODES.has(String(t.mode))) {
        errors.push(`${prefix} (${t.id}): نوع الصفقة (mode) غير صالح.`);
        continue;
      }
      if (!VALID_DIRECTIONS.has(String(t.direction))) {
        errors.push(`${prefix} (${t.id}): اتجاه الصفقة (direction) غير صالح.`);
        continue;
      }
      if (!VALID_OUTCOMES.has(String(t.outcome))) {
        errors.push(`${prefix} (${t.id}): نتيجة الصفقة (outcome) غير صالحة.`);
        continue;
      }
      if (t.pnl !== null && t.pnl !== undefined && (typeof t.pnl !== 'number' || !Number.isFinite(t.pnl))) {
        errors.push(`${prefix} (${t.id}): قيمة الربح/الخسارة (pnl) غير صالحة.`);
        continue;
      }
      if (
        t.rMultiple !== null &&
        t.rMultiple !== undefined &&
        (typeof t.rMultiple !== 'number' || !Number.isFinite(t.rMultiple))
      ) {
        errors.push(`${prefix} (${t.id}): قيمة مضاعف المخاطرة (rMultiple) غير صالحة.`);
        continue;
      }
      if (typeof t.marketId !== 'string' || !t.marketId.trim()) {
        errors.push(`${prefix} (${t.id}): السوق (marketId) مفقود.`);
        continue;
      }

      const now = new Date().toISOString();
      validTrades.push({
        ...(t as unknown as Trade),
        session: VALID_SESSIONS.has(String(t.session)) ? (t.session as Trade['session']) : 'ny_am',
        reviewStatus: VALID_REVIEW_STATUS.has(String(t.reviewStatus))
          ? (t.reviewStatus as Trade['reviewStatus'])
          : 'pending',
        mistakes: Array.isArray(t.mistakes) ? t.mistakes.map(String) : [],
        tags: Array.isArray(t.tags) ? t.tags.map(String) : [],
        attachmentIds: Array.isArray(t.attachmentIds) ? t.attachmentIds.map(String) : [],
        ict: isPlainObject(t.ict) ? (t.ict as Trade['ict']) : {},
        strategyId: typeof t.strategyId === 'string' ? t.strategyId : '',
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : now,
        updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : now,
        version: typeof t.version === 'number' && t.version >= 1 ? t.version : 1,
      });
    }
  }

  // Validate strategies & markets
  const validStrategies: StrategyDefinition[] = [];
  if (parsed.strategies !== undefined && !Array.isArray(parsed.strategies)) {
    errors.push('حقل الاستراتيجيات (strategies) يجب أن يكون قائمة.');
  } else if (Array.isArray(parsed.strategies)) {
    for (const s of parsed.strategies) {
      if (isPlainObject(s) && typeof s.id === 'string' && typeof s.name === 'string') {
        validStrategies.push({
          id: s.id,
          name: s.name,
          description: typeof s.description === 'string' ? s.description : undefined,
          color: typeof s.color === 'string' ? s.color : '#3b82f6',
        });
      }
    }
  }

  const validMarkets: MarketDefinition[] = [];
  if (parsed.markets !== undefined && !Array.isArray(parsed.markets)) {
    errors.push('حقل الأسواق (markets) يجب أن يكون قائمة.');
  } else if (Array.isArray(parsed.markets)) {
    for (const m of parsed.markets) {
      if (isPlainObject(m) && typeof m.id === 'string' && typeof m.shortLabel === 'string') {
        validMarkets.push(m as unknown as MarketDefinition);
      }
    }
  }

  // Validate daily notes
  const validDailyNotes: Record<string, DailyJournalEntry> = {};
  if (parsed.dailyNotes !== undefined && !isPlainObject(parsed.dailyNotes)) {
    errors.push('حقل الملاحظات اليومية (dailyNotes) غير صالح.');
  } else if (isPlainObject(parsed.dailyNotes)) {
    for (const [dateKey, entry] of Object.entries(parsed.dailyNotes)) {
      if (!ISO_DATE_RE.test(dateKey) || !isPlainObject(entry)) {
        warnings.push(`تم تجاهل ملاحظة يومية غير صالحة للمفتاح: ${dateKey}`);
        continue;
      }
      validDailyNotes[dateKey] = {
        date: dateKey,
        note: typeof entry.note === 'string' ? entry.note : '',
        biasNote: typeof entry.biasNote === 'string' ? entry.biasNote : undefined,
        mood: typeof entry.mood === 'string' ? entry.mood : undefined,
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString(),
        version: typeof entry.version === 'number' && entry.version >= 1 ? entry.version : 1,
      };
    }
  }

  // Validate attachments
  const validAttachments: TradeAttachment[] = [];
  if (parsed.attachments !== undefined && !Array.isArray(parsed.attachments)) {
    errors.push('حقل المرفقات (attachments) يجب أن يكون قائمة.');
  } else if (Array.isArray(parsed.attachments)) {
    for (let i = 0; i < parsed.attachments.length; i++) {
      const att = parsed.attachments[i];
      if (!isPlainObject(att) || typeof att.id !== 'string' || typeof att.tradeId !== 'string') {
        warnings.push(`تم تجاهل المرفق رقم ${i + 1} لأن بياناته ناقصة.`);
        continue;
      }
      if (att.dataUrl !== undefined && (typeof att.dataUrl !== 'string' || !att.dataUrl.startsWith('data:image/'))) {
        warnings.push(`المرفق (${att.id}) لا يحتوي على صورة صالحة بصيغة data:image/.`);
        continue;
      }
      validAttachments.push({
        id: att.id,
        tradeId: att.tradeId,
        name: typeof att.name === 'string' ? att.name : `chart-${att.id}.png`,
        tag: VALID_ATTACHMENT_TAGS.has(String(att.tag)) ? (att.tag as TradeAttachment['tag']) : 'before',
        caption: typeof att.caption === 'string' ? att.caption : undefined,
        mimeType: typeof att.mimeType === 'string' ? att.mimeType : 'image/png',
        size: typeof att.size === 'number' && att.size >= 0 ? att.size : 0,
        createdAt: typeof att.createdAt === 'string' ? att.createdAt : new Date().toISOString(),
        updatedAt: typeof att.updatedAt === 'string' ? att.updatedAt : new Date().toISOString(),
        dataUrl: typeof att.dataUrl === 'string' ? att.dataUrl : undefined,
        storagePath: typeof att.storagePath === 'string' ? att.storagePath : null,
        syncStatus: 'pending_upload',
      });
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors: errors.slice(0, 12),
      warnings,
    };
  }

  const rawSettings = parsed.settings as Record<string, unknown>;
  const safeSettings: AccountSettings = {
    ...DEFAULT_SETTINGS,
    accountName:
      typeof rawSettings.accountName === 'string'
        ? rawSettings.accountName
        : DEFAULT_SETTINGS.accountName,
    startingBalance:
      typeof rawSettings.startingBalance === 'number' && Number.isFinite(rawSettings.startingBalance)
        ? rawSettings.startingBalance
        : DEFAULT_SETTINGS.startingBalance,
    currency: rawSettings.currency === 'EUR' ? 'EUR' : 'USD',
    defaultRiskPercent:
      typeof rawSettings.defaultRiskPercent === 'number' && Number.isFinite(rawSettings.defaultRiskPercent)
        ? rawSettings.defaultRiskPercent
        : DEFAULT_SETTINGS.defaultRiskPercent,
    defaultMarketId:
      typeof rawSettings.defaultMarketId === 'string'
        ? rawSettings.defaultMarketId
        : DEFAULT_SETTINGS.defaultMarketId,
    defaultMode: rawSettings.defaultMode === 'backtest' ? 'backtest' : 'live',
    displayMetric: rawSettings.displayMetric === 'r' ? 'r' : 'pnl',
    showWeekendsInCalendar:
      typeof rawSettings.showWeekendsInCalendar === 'boolean'
        ? rawSettings.showWeekendsInCalendar
        : DEFAULT_SETTINGS.showWeekendsInCalendar,
  };

  const payload: BackupPayload = {
    version: typeof parsed.version === 'number' ? parsed.version : BACKUP_VERSION,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    app: 'TradeLog',
    settings: safeSettings,
    markets: validMarkets.length > 0 ? validMarkets : DEFAULT_MARKETS,
    strategies: validStrategies.length > 0 ? validStrategies : DEFAULT_STRATEGIES,
    trades: validTrades,
    dailyNotes: validDailyNotes,
    attachments: validAttachments,
  };

  if (validStrategies.length === 0) {
    warnings.push('الملف لا يحتوي على استراتيجيات مخصصة؛ سيتم استخدام الافتراضية.');
  }
  if (validMarkets.length === 0) {
    warnings.push('الملف لا يحتوي على أسواق مخصصة؛ سيتم استخدام الافتراضية.');
  }

  return {
    valid: true,
    payload,
    errors: [],
    warnings,
    summary: {
      version: payload.version,
      exportedAt: payload.exportedAt,
      tradesCount: validTrades.length,
      liveCount: validTrades.filter((t) => t.mode === 'live').length,
      backtestCount: validTrades.filter((t) => t.mode === 'backtest').length,
      strategiesCount: payload.strategies.length,
      marketsCount: payload.markets.length,
      dailyNotesCount: Object.keys(validDailyNotes).length,
      attachmentsCount: validAttachments.length,
    },
  };
}

export async function parseAndValidateBackupFile(file: File): Promise<BackupValidationResult> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      valid: false,
      errors: ['حجم الملف يتجاوز الحد المسموح (50 ميجابايت).'],
      warnings: [],
    };
  }
  const text = await file.text();
  return validateBackupText(text);
}

/** Backwards-compatible helper that throws on invalid files */
export async function parseAndValidateBackup(file: File): Promise<BackupPayload> {
  const result = await parseAndValidateBackupFile(file);
  if (!result.valid || !result.payload) {
    throw new Error(result.errors.join(' • ') || 'ملف النسخة الاحتياطية غير صالح أو تالف.');
  }
  return result.payload;
}

export async function createSafetySnapshot(
  state: TradeRepositoryState,
  reason: SafetySnapshot['reason'],
  label: string
): Promise<SafetySnapshot> {
  const payload = await exportFullBackup(state, true);
  const snapshot: SafetySnapshot = {
    id: createId('snap'),
    reason,
    createdAt: new Date().toISOString(),
    label,
    summary: {
      tradesCount: payload.trades.length,
      dailyNotesCount: Object.keys(payload.dailyNotes).length,
      attachmentsCount: payload.attachments?.length ?? 0,
    },
    payload,
  };
  await tradeRepository.saveSnapshot(snapshot);
  return snapshot;
}
