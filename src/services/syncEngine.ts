import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AccountSettings,
  ConflictResolutionChoice,
  DailyJournalEntry,
  ITradeRepository,
  MarketDefinition,
  SettingsSyncEnvelope,
  StrategyDefinition,
  SyncBaseSnapshot,
  SyncConflict,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { createId } from '../utils/format';

export const ATTACHMENTS_BUCKET = 'trade-attachments';

/**
 * Deterministic lightweight hash for comparing record content across devices
 * without relying blindly on wall-clock timestamps.
 */
export function stableContentHash(value: unknown): string {
  const canonical = JSON.stringify(sortKeysDeep(value));
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeysDeep(v);
    }
    return out;
  }
  return value;
}

export function tradeContentFingerprint(trade: Trade): string {
  const { lastSyncedAt: _l, userId: _u, version: _v, updatedAt: _up, ...core } = trade;
  return stableContentHash(core);
}

export function noteContentFingerprint(note: DailyJournalEntry): string {
  const { version: _v, updatedAt: _up, ...core } = note;
  return stableContentHash(core);
}

export function settingsContentFingerprint(env: Pick<SettingsSyncEnvelope, 'settings' | 'strategies' | 'markets'>): string {
  return stableContentHash({
    settings: env.settings,
    strategies: env.strategies,
    markets: env.markets,
  });
}

function mimeToExt(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'png';
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('تعذر تحويل الصورة.'));
    reader.readAsDataURL(blob);
  });
}

export interface RemoteDataset {
  trades: Trade[];
  dailyNotes: DailyJournalEntry[];
  settingsEnvelope: SettingsSyncEnvelope | null;
  attachments: TradeAttachment[];
}

export interface SyncTransport {
  pullAll(userId: string): Promise<RemoteDataset>;
  upsertTrade(userId: string, trade: Trade): Promise<Trade>;
  deleteTradeSoft(userId: string, tradeId: string, deletedAt: string, version: number): Promise<void>;
  upsertDailyNote(userId: string, note: DailyJournalEntry): Promise<DailyJournalEntry>;
  upsertSettings(userId: string, envelope: SettingsSyncEnvelope): Promise<SettingsSyncEnvelope>;
  uploadAttachment(userId: string, attachment: TradeAttachment): Promise<TradeAttachment>;
  downloadAttachmentDataUrl(storagePath: string): Promise<string>;
  deleteAttachmentSoft(userId: string, attachmentId: string, storagePath: string | null, deletedAt: string): Promise<void>;
}

interface TradeRow {
  user_id: string;
  id: string;
  data: Trade;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface SettingsRow {
  user_id: string;
  account_settings: AccountSettings;
  strategies: StrategyDefinition[];
  markets: MarketDefinition[];
  version: number;
  updated_at: string;
}

interface DailyNoteRow {
  user_id: string;
  date: string;
  note: string;
  bias_note: string | null;
  mood: string | null;
  version: number;
  updated_at: string;
  deleted_at: string | null;
}

interface AttachmentRow {
  user_id: string;
  id: string;
  trade_id: string;
  name: string;
  tag: TradeAttachment['tag'];
  caption: string | null;
  mime_type: string;
  size: number;
  storage_path: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export class SupabaseSyncTransport implements SyncTransport {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async pullAll(userId: string): Promise<RemoteDataset> {
    const [tradesRes, notesRes, settingsRes, attRes] = await Promise.all([
      this.client.from('trades').select('*').eq('user_id', userId),
      this.client.from('daily_notes').select('*').eq('user_id', userId),
      this.client.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
      this.client.from('trade_attachments').select('*').eq('user_id', userId),
    ]);

    if (tradesRes.error) throw new Error(`فشل جلب الصفقات: ${tradesRes.error.message}`);
    if (notesRes.error) throw new Error(`فشل جلب الملاحظات اليومية: ${notesRes.error.message}`);
    if (settingsRes.error) throw new Error(`فشل جلب الإعدادات: ${settingsRes.error.message}`);
    if (attRes.error) throw new Error(`فشل جلب بيانات المرفقات: ${attRes.error.message}`);

    const trades: Trade[] = ((tradesRes.data ?? []) as TradeRow[]).map((row) => ({
      ...row.data,
      id: row.id,
      userId: row.user_id,
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      lastSyncedAt: new Date().toISOString(),
    }));

    const dailyNotes: DailyJournalEntry[] = ((notesRes.data ?? []) as DailyNoteRow[]).map((row) => ({
      date: row.date,
      note: row.note,
      biasNote: row.bias_note ?? undefined,
      mood: row.mood ?? undefined,
      version: row.version,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    }));

    const sRow = settingsRes.data as SettingsRow | null;
    const settingsEnvelope: SettingsSyncEnvelope | null = sRow
      ? {
          settings: sRow.account_settings,
          strategies: Array.isArray(sRow.strategies) ? sRow.strategies : [],
          markets: Array.isArray(sRow.markets) ? sRow.markets : [],
          version: sRow.version,
          updatedAt: sRow.updated_at,
        }
      : null;

    const attachments: TradeAttachment[] = ((attRes.data ?? []) as AttachmentRow[]).map((row) => ({
      id: row.id,
      tradeId: row.trade_id,
      name: row.name,
      tag: row.tag,
      caption: row.caption ?? undefined,
      mimeType: row.mime_type,
      size: row.size,
      storagePath: row.storage_path,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      syncStatus: 'synced',
    }));

    return { trades, dailyNotes, settingsEnvelope, attachments };
  }

  async upsertTrade(userId: string, trade: Trade): Promise<Trade> {
    const version = (trade.version ?? 0) >= 1 ? (trade.version as number) : 1;
    const updatedAt = trade.updatedAt || new Date().toISOString();
    const row = {
      user_id: userId,
      id: trade.id,
      date: trade.date,
      mode: trade.mode,
      market_id: trade.marketId,
      outcome: trade.outcome,
      pnl: trade.pnl ?? null,
      r_multiple: trade.rMultiple ?? null,
      data: { ...trade, userId, version, updatedAt },
      version,
      created_at: trade.createdAt || updatedAt,
      updated_at: updatedAt,
      deleted_at: trade.deletedAt ?? null,
    };

    const { data, error } = await this.client
      .from('trades')
      .upsert(row, { onConflict: 'user_id,id' })
      .select()
      .single();

    if (error) throw new Error(`فشل حفظ الصفقة في السحابة: ${error.message}`);
    const saved = data as TradeRow;
    return {
      ...saved.data,
      id: saved.id,
      userId: saved.user_id,
      version: saved.version,
      createdAt: saved.created_at,
      updatedAt: saved.updated_at,
      deletedAt: saved.deleted_at,
      lastSyncedAt: new Date().toISOString(),
    };
  }

  async deleteTradeSoft(
    userId: string,
    tradeId: string,
    deletedAt: string,
    version: number
  ): Promise<void> {
    const { error } = await this.client
      .from('trades')
      .update({ deleted_at: deletedAt, updated_at: deletedAt, version })
      .eq('user_id', userId)
      .eq('id', tradeId);

    if (error) throw new Error(`فشل مزامنة حذف الصفقة: ${error.message}`);
  }

  async upsertDailyNote(userId: string, note: DailyJournalEntry): Promise<DailyJournalEntry> {
    const version = (note.version ?? 0) >= 1 ? (note.version as number) : 1;
    const { data, error } = await this.client
      .from('daily_notes')
      .upsert(
        {
          user_id: userId,
          date: note.date,
          note: note.note,
          bias_note: note.biasNote ?? null,
          mood: note.mood ?? null,
          version,
          updated_at: note.updatedAt || new Date().toISOString(),
          deleted_at: note.deletedAt ?? null,
        },
        { onConflict: 'user_id,date' }
      )
      .select()
      .single();

    if (error) throw new Error(`فشل حفظ الملاحظة اليومية سحابياً: ${error.message}`);
    const row = data as DailyNoteRow;
    return {
      date: row.date,
      note: row.note,
      biasNote: row.bias_note ?? undefined,
      mood: row.mood ?? undefined,
      version: row.version,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    };
  }

  async upsertSettings(
    userId: string,
    envelope: SettingsSyncEnvelope
  ): Promise<SettingsSyncEnvelope> {
    const { data, error } = await this.client
      .from('user_settings')
      .upsert(
        {
          user_id: userId,
          account_settings: envelope.settings,
          strategies: envelope.strategies,
          markets: envelope.markets,
          version: envelope.version,
          updated_at: envelope.updatedAt,
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) throw new Error(`فشل مزامنة الإعدادات: ${error.message}`);
    const row = data as SettingsRow;
    return {
      settings: row.account_settings,
      strategies: Array.isArray(row.strategies) ? row.strategies : [],
      markets: Array.isArray(row.markets) ? row.markets : [],
      version: row.version,
      updatedAt: row.updated_at,
    };
  }

  async uploadAttachment(userId: string, attachment: TradeAttachment): Promise<TradeAttachment> {
    const ext = mimeToExt(attachment.mimeType);
    const storagePath = attachment.storagePath || `${userId}/${attachment.tradeId}/${attachment.id}.${ext}`;

    if (attachment.dataUrl) {
      const blob = dataUrlToBlob(attachment.dataUrl);
      const { error: uploadError } = await this.client.storage
        .from(ATTACHMENTS_BUCKET)
        .upload(storagePath, blob, {
          contentType: attachment.mimeType,
          upsert: true,
        });
      if (uploadError) {
        throw new Error(`فشل رفع الصورة إلى التخزين السحابي: ${uploadError.message}`);
      }
    }

    const updatedAt = new Date().toISOString();
    const { error: metaError } = await this.client.from('trade_attachments').upsert(
      {
        user_id: userId,
        id: attachment.id,
        trade_id: attachment.tradeId,
        name: attachment.name,
        tag: attachment.tag,
        caption: attachment.caption ?? null,
        mime_type: attachment.mimeType,
        size: attachment.size,
        storage_path: storagePath,
        created_at: attachment.createdAt,
        updated_at: updatedAt,
        deleted_at: null,
      },
      { onConflict: 'user_id,id' }
    );

    if (metaError) {
      throw new Error(`فشل حفظ بيانات المرفق في السحابة: ${metaError.message}`);
    }

    return {
      ...attachment,
      storagePath,
      updatedAt,
      syncStatus: 'synced',
    };
  }

  async downloadAttachmentDataUrl(storagePath: string): Promise<string> {
    const { data, error } = await this.client.storage
      .from(ATTACHMENTS_BUCKET)
      .download(storagePath);
    if (error || !data) {
      throw new Error(`فشل تنزيل الصورة من السحابة: ${error?.message ?? 'بيانات مفقودة'}`);
    }
    return blobToDataUrl(data);
  }

  async deleteAttachmentSoft(
    userId: string,
    attachmentId: string,
    storagePath: string | null,
    deletedAt: string
  ): Promise<void> {
    const { error } = await this.client
      .from('trade_attachments')
      .update({ deleted_at: deletedAt, updated_at: deletedAt })
      .eq('user_id', userId)
      .eq('id', attachmentId);

    if (error) throw new Error(`فشل مزامنة حذف المرفق: ${error.message}`);
    if (storagePath) {
      await this.client.storage.from(ATTACHMENTS_BUCKET).remove([storagePath]);
    }
  }
}

export interface SyncRunResult {
  nextState: TradeRepositoryState;
  conflicts: SyncConflict[];
  pushedCount: number;
  pulledCount: number;
  uploadedAttachments: number;
  downloadedAttachments: number;
  pendingOutboxCount: number;
  syncedAt: string;
}

/**
 * Full 3-way synchronization engine:
 * - Never blindly overwrites concurrent edits (creates persisted SyncConflict records instead!).
 * - Keeps offline mutations in IndexedDB outbox until connectivity returns.
 * - Never deletes cloud data on network/DB errors.
 */
export async function runCloudSync(params: {
  userId: string;
  localState: TradeRepositoryState;
  repository: ITradeRepository;
  transport: SyncTransport;
}): Promise<SyncRunResult> {
  const { userId, localState, repository, transport } = params;

  const remote = await transport.pullAll(userId);
  const existingBases = await repository.getAllBaseSnapshots();
  const baseMap = new Map<string, SyncBaseSnapshot>(existingBases.map((b) => [b.key, b]));
  const existingConflicts = await repository.getConflicts();
  const conflictMap = new Map<string, SyncConflict>(existingConflicts.map((c) => [c.id, c]));
  const outbox = await repository.getOutbox();

  let pushedCount = 0;
  let pulledCount = 0;
  let uploadedAttachments = 0;
  let downloadedAttachments = 0;

  // Map deleted trade IDs from outbox tombstones so offline deletes are respected safely
  const pendingDeletedTradeIds = new Set<string>(
    outbox
      .filter((o) => o.entityType === 'trade' && o.operation === 'delete')
      .map((o) => o.entityId)
  );

  // ================== 1. Sync Trades (3-way merge + conflict detection) ==================
  const localTradesMap = new Map<string, Trade>(localState.trades.map((t) => [t.id, t]));
  const remoteTradesMap = new Map<string, Trade>(remote.trades.map((t) => [t.id, t]));
  const allTradeIds = new Set<string>([...localTradesMap.keys(), ...remoteTradesMap.keys()]);
  const mergedTrades: Trade[] = [];

  for (const id of allTradeIds) {
    const baseKey = `trade:${id}`;
    const base = baseMap.get(baseKey);
    const local = localTradesMap.get(id);
    const remoteTrade = remoteTradesMap.get(id);

    // Handle offline delete tombstone
    if (pendingDeletedTradeIds.has(id) && !local) {
      if (remoteTrade && !remoteTrade.deletedAt) {
        const remoteHash = tradeContentFingerprint(remoteTrade);
        const remoteChanged = base ? remoteHash !== base.contentHash : true;
        if (remoteChanged && base) {
          // Remote was modified AFTER local deletion -> conflict!
          const conflict: SyncConflict = {
            id: baseKey,
            entityType: 'trade',
            entityId: id,
            label: `${remoteTrade.marketId} — ${remoteTrade.date}`,
            localVersion: { ...remoteTrade, deletedAt: new Date().toISOString() },
            remoteVersion: remoteTrade,
            localUpdatedAt: new Date().toISOString(),
            remoteUpdatedAt: remoteTrade.updatedAt,
            detectedAt: new Date().toISOString(),
            reason: 'تم حذف الصفقة محلياً بينما تم تعديلها على جهاز آخر.',
          };
          await repository.putConflict(conflict);
          conflictMap.set(conflict.id, conflict);
          mergedTrades.push(remoteTrade);
          continue;
        }
        await transport.deleteTradeSoft(
          userId,
          id,
          new Date().toISOString(),
          (remoteTrade.version ?? 1) + 1
        );
        pushedCount += 1;
      }
      await repository.deleteBaseSnapshot(baseKey);
      continue;
    }

    // Remote-only trade
    if (!local && remoteTrade) {
      if (remoteTrade.deletedAt) {
        await repository.deleteBaseSnapshot(baseKey);
        continue;
      }
      mergedTrades.push(remoteTrade);
      await repository.putBaseSnapshot({
        key: baseKey,
        entityType: 'trade',
        entityId: id,
        updatedAt: remoteTrade.updatedAt,
        version: remoteTrade.version ?? 1,
        contentHash: tradeContentFingerprint(remoteTrade),
      });
      pulledCount += 1;
      continue;
    }

    // Local-only trade
    if (local && !remoteTrade) {
      if (local.deletedAt) {
        await repository.deleteBaseSnapshot(baseKey);
        continue;
      }
      // Do NOT auto-push untouched sample trades unless the user explicitly created/edited them
      if (local.isSample && !outbox.some((o) => o.entityType === 'trade' && o.entityId === id)) {
        mergedTrades.push(local);
        continue;
      }
      const saved = await transport.upsertTrade(userId, {
        ...local,
        version: local.version ?? 1,
        userId,
      });
      mergedTrades.push(saved);
      await repository.putBaseSnapshot({
        key: baseKey,
        entityType: 'trade',
        entityId: id,
        updatedAt: saved.updatedAt,
        version: saved.version ?? 1,
        contentHash: tradeContentFingerprint(saved),
      });
      pushedCount += 1;
      continue;
    }

    // Both local & remote exist
    if (local && remoteTrade) {
      // Remote deleted softly
      if (remoteTrade.deletedAt && !local.deletedAt) {
        const localHash = tradeContentFingerprint(local);
        const localChanged = base ? localHash !== base.contentHash : true;
        if (localChanged) {
          const conflict: SyncConflict = {
            id: baseKey,
            entityType: 'trade',
            entityId: id,
            label: `${local.marketId} — ${local.date}`,
            localVersion: local,
            remoteVersion: remoteTrade,
            localUpdatedAt: local.updatedAt,
            remoteUpdatedAt: remoteTrade.updatedAt,
            detectedAt: new Date().toISOString(),
            reason: 'تم تعديل الصفقة محلياً بينما تم حذفها على جهاز آخر.',
          };
          await repository.putConflict(conflict);
          conflictMap.set(conflict.id, conflict);
          mergedTrades.push(local);
        } else {
          await repository.deleteBaseSnapshot(baseKey);
        }
        continue;
      }

      if (remoteTrade.deletedAt && local.deletedAt) {
        await repository.deleteBaseSnapshot(baseKey);
        continue;
      }

      const localHash = tradeContentFingerprint(local);
      const remoteHash = tradeContentFingerprint(remoteTrade);

      // Identical content -> converged cleanly
      if (localHash === remoteHash) {
        mergedTrades.push(remoteTrade);
        await repository.putBaseSnapshot({
          key: baseKey,
          entityType: 'trade',
          entityId: id,
          updatedAt: remoteTrade.updatedAt,
          version: remoteTrade.version ?? 1,
          contentHash: remoteHash,
        });
        if (conflictMap.has(baseKey)) {
          await repository.deleteConflict(baseKey);
          conflictMap.delete(baseKey);
        }
        continue;
      }

      const localChanged = base ? localHash !== base.contentHash : true;
      const remoteChanged = base ? remoteHash !== base.contentHash : true;

      if (localChanged && !remoteChanged) {
        // Only local changed -> safe push with incremented version
        const saved = await transport.upsertTrade(userId, {
          ...local,
          version: Math.max(local.version ?? 1, remoteTrade.version ?? 1) + 1,
          updatedAt: new Date().toISOString(),
          userId,
        });
        mergedTrades.push(saved);
        await repository.putBaseSnapshot({
          key: baseKey,
          entityType: 'trade',
          entityId: id,
          updatedAt: saved.updatedAt,
          version: saved.version ?? 1,
          contentHash: tradeContentFingerprint(saved),
        });
        pushedCount += 1;
      } else if (!localChanged && remoteChanged) {
        // Only remote changed -> safe pull
        mergedTrades.push(remoteTrade);
        await repository.putBaseSnapshot({
          key: baseKey,
          entityType: 'trade',
          entityId: id,
          updatedAt: remoteTrade.updatedAt,
          version: remoteTrade.version ?? 1,
          contentHash: remoteHash,
        });
        pulledCount += 1;
      } else {
        // TRUE CONFLICT (both changed, OR diverged with no common base)!
        // NEVER blindly overwrite! Keep local active in UI AND persist BOTH versions for user resolution.
        const conflict: SyncConflict = {
          id: baseKey,
          entityType: 'trade',
          entityId: id,
          label: `${local.marketId} — ${local.date}`,
          localVersion: local,
          remoteVersion: remoteTrade,
          localUpdatedAt: local.updatedAt,
          remoteUpdatedAt: remoteTrade.updatedAt,
          detectedAt: new Date().toISOString(),
          reason: base
            ? 'تم تعديل هذه الصفقة على جهازين مختلفين منذ آخر مزامنة.'
            : 'توجد نسختان مختلفتان لنفس الصفقة دون نقطة مزامنة مشتركة.',
        };
        await repository.putConflict(conflict);
        conflictMap.set(conflict.id, conflict);
        mergedTrades.push(local);
      }
    }
  }

  // ================== 2. Sync Daily Notes ==================
  const mergedNotes: Record<string, DailyJournalEntry> = { ...localState.dailyNotes };
  const remoteNotesMap = new Map(remote.dailyNotes.map((n) => [n.date, n]));
  const allNoteDates = new Set([...Object.keys(mergedNotes), ...remoteNotesMap.keys()]);

  for (const dateKey of allNoteDates) {
    const baseKey = `daily_note:${dateKey}`;
    const base = baseMap.get(baseKey);
    const localNote = localState.dailyNotes[dateKey];
    const remoteNote = remoteNotesMap.get(dateKey);

    if (!localNote && remoteNote && !remoteNote.deletedAt) {
      mergedNotes[dateKey] = remoteNote;
      await repository.putBaseSnapshot({
        key: baseKey,
        entityType: 'daily_note',
        entityId: dateKey,
        updatedAt: remoteNote.updatedAt,
        version: remoteNote.version ?? 1,
        contentHash: noteContentFingerprint(remoteNote),
      });
      pulledCount += 1;
    } else if (localNote && !remoteNote) {
      const saved = await transport.upsertDailyNote(userId, localNote);
      mergedNotes[dateKey] = saved;
      await repository.putBaseSnapshot({
        key: baseKey,
        entityType: 'daily_note',
        entityId: dateKey,
        updatedAt: saved.updatedAt,
        version: saved.version ?? 1,
        contentHash: noteContentFingerprint(saved),
      });
      pushedCount += 1;
    } else if (localNote && remoteNote) {
      const lHash = noteContentFingerprint(localNote);
      const rHash = noteContentFingerprint(remoteNote);
      if (lHash === rHash) {
        mergedNotes[dateKey] = remoteNote;
        await repository.putBaseSnapshot({
          key: baseKey,
          entityType: 'daily_note',
          entityId: dateKey,
          updatedAt: remoteNote.updatedAt,
          version: remoteNote.version ?? 1,
          contentHash: rHash,
        });
      } else {
        const localChanged = base ? lHash !== base.contentHash : true;
        const remoteChanged = base ? rHash !== base.contentHash : true;
        if (localChanged && !remoteChanged) {
          const saved = await transport.upsertDailyNote(userId, {
            ...localNote,
            version: Math.max(localNote.version ?? 1, remoteNote.version ?? 1) + 1,
            updatedAt: new Date().toISOString(),
          });
          mergedNotes[dateKey] = saved;
          await repository.putBaseSnapshot({
            key: baseKey,
            entityType: 'daily_note',
            entityId: dateKey,
            updatedAt: saved.updatedAt,
            version: saved.version ?? 1,
            contentHash: noteContentFingerprint(saved),
          });
          pushedCount += 1;
        } else if (!localChanged && remoteChanged) {
          mergedNotes[dateKey] = remoteNote;
          await repository.putBaseSnapshot({
            key: baseKey,
            entityType: 'daily_note',
            entityId: dateKey,
            updatedAt: remoteNote.updatedAt,
            version: remoteNote.version ?? 1,
            contentHash: rHash,
          });
          pulledCount += 1;
        } else {
          const conflict: SyncConflict = {
            id: baseKey,
            entityType: 'daily_note',
            entityId: dateKey,
            label: `ملاحظات يوم ${dateKey}`,
            localVersion: localNote,
            remoteVersion: remoteNote,
            localUpdatedAt: localNote.updatedAt,
            remoteUpdatedAt: remoteNote.updatedAt,
            detectedAt: new Date().toISOString(),
            reason: 'تم تعديل ملاحظات هذا اليوم على جهازين مختلفين.',
          };
          await repository.putConflict(conflict);
          conflictMap.set(conflict.id, conflict);
        }
      }
    }
  }

  // ================== 3. Sync Account Settings / Strategies / Markets ==================
  const settingsBaseKey = 'settings:account';
  const settingsBase = baseMap.get(settingsBaseKey);
  const localEnv: SettingsSyncEnvelope = {
    settings: localState.settings,
    strategies: localState.strategies,
    markets: localState.markets,
    updatedAt: localState.settingsUpdatedAt ?? new Date().toISOString(),
    version: localState.settingsVersion ?? 1,
  };
  let mergedEnv = localEnv;

  if (!remote.settingsEnvelope) {
    const saved = await transport.upsertSettings(userId, localEnv);
    mergedEnv = saved;
    await repository.putBaseSnapshot({
      key: settingsBaseKey,
      entityType: 'settings',
      entityId: 'account',
      updatedAt: saved.updatedAt,
      version: saved.version,
      contentHash: settingsContentFingerprint(saved),
    });
    pushedCount += 1;
  } else {
    const lHash = settingsContentFingerprint(localEnv);
    const rHash = settingsContentFingerprint(remote.settingsEnvelope);
    if (lHash === rHash) {
      mergedEnv = remote.settingsEnvelope;
      await repository.putBaseSnapshot({
        key: settingsBaseKey,
        entityType: 'settings',
        entityId: 'account',
        updatedAt: remote.settingsEnvelope.updatedAt,
        version: remote.settingsEnvelope.version,
        contentHash: rHash,
      });
    } else {
      const localChanged = settingsBase ? lHash !== settingsBase.contentHash : true;
      const remoteChanged = settingsBase ? rHash !== settingsBase.contentHash : false;
      if (localChanged && !remoteChanged) {
        const saved = await transport.upsertSettings(userId, {
          ...localEnv,
          version: Math.max(localEnv.version, remote.settingsEnvelope.version) + 1,
          updatedAt: new Date().toISOString(),
        });
        mergedEnv = saved;
        await repository.putBaseSnapshot({
          key: settingsBaseKey,
          entityType: 'settings',
          entityId: 'account',
          updatedAt: saved.updatedAt,
          version: saved.version,
          contentHash: settingsContentFingerprint(saved),
        });
        pushedCount += 1;
      } else if (!localChanged && remoteChanged) {
        mergedEnv = remote.settingsEnvelope;
        await repository.putBaseSnapshot({
          key: settingsBaseKey,
          entityType: 'settings',
          entityId: 'account',
          updatedAt: remote.settingsEnvelope.updatedAt,
          version: remote.settingsEnvelope.version,
          contentHash: rHash,
        });
        pulledCount += 1;
      } else {
        // Prefer keeping both safe by flagging a conflict instead of overwriting settings/strategies
        const conflict: SyncConflict = {
          id: settingsBaseKey,
          entityType: 'settings',
          entityId: 'account',
          label: 'إعدادات الحساب والاستراتيجيات والأسواق',
          localVersion: localEnv,
          remoteVersion: remote.settingsEnvelope,
          localUpdatedAt: localEnv.updatedAt,
          remoteUpdatedAt: remote.settingsEnvelope.updatedAt,
          detectedAt: new Date().toISOString(),
          reason: 'تم تعديل الإعدادات أو الاستراتيجيات أو الأسواق على جهازين مختلفين.',
        };
        await repository.putConflict(conflict);
        conflictMap.set(conflict.id, conflict);
      }
    }
  }

  // ================== 4. Sync Attachments (IndexedDB <-> Supabase Storage) ==================
  const localAttachments = await repository.getAllAttachments();
  const localAttMap = new Map(localAttachments.map((a) => [a.id, a]));
  const remoteAttMap = new Map(remote.attachments.map((a) => [a.id, a]));

  const pendingDeletedAtts = outbox.filter(
    (o) => o.entityType === 'attachment' && o.operation === 'delete'
  );
  for (const del of pendingDeletedAtts) {
    const r = remoteAttMap.get(del.entityId);
    if (r && !r.deletedAt) {
      await transport.deleteAttachmentSoft(
        userId,
        r.id,
        r.storagePath ?? null,
        new Date().toISOString()
      );
      pushedCount += 1;
    }
  }

  // Upload local attachments that aren't synced remotely yet
  for (const localAtt of localAttachments) {
    if (localAtt.deletedAt) continue;
    const remoteAtt = remoteAttMap.get(localAtt.id);
    if (!remoteAtt && localAtt.dataUrl) {
      const uploaded = await transport.uploadAttachment(userId, localAtt);
      await repository.saveAttachment(uploaded);
      uploadedAttachments += 1;
    }
  }

  // Download remote attachments missing locally (so images appear on second device!)
  for (const remoteAtt of remote.attachments) {
    if (remoteAtt.deletedAt) {
      if (localAttMap.has(remoteAtt.id)) {
        await repository.deleteAttachment(remoteAtt.id);
      }
      continue;
    }
    const localAtt = localAttMap.get(remoteAtt.id);
    if ((!localAtt || !localAtt.dataUrl) && remoteAtt.storagePath) {
      const dataUrl = await transport.downloadAttachmentDataUrl(remoteAtt.storagePath);
      await repository.saveAttachment({
        ...remoteAtt,
        dataUrl,
        syncStatus: 'synced',
      });
      downloadedAttachments += 1;
    }
  }

  // Clear processed outbox items (only those that didn't turn into unresolved conflicts)
  for (const item of outbox) {
    const key = `${item.entityType}:${item.entityId}`;
    if (!conflictMap.has(key)) {
      await repository.deleteOutboxItem(item.id);
    }
  }

  mergedTrades.sort((a, b) =>
    `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`)
  );

  const nextState: TradeRepositoryState = {
    trades: mergedTrades,
    dailyNotes: mergedNotes,
    settings: mergedEnv.settings,
    strategies: mergedEnv.strategies.length > 0 ? mergedEnv.strategies : localState.strategies,
    markets: mergedEnv.markets.length > 0 ? mergedEnv.markets : localState.markets,
    settingsUpdatedAt: mergedEnv.updatedAt,
    settingsVersion: mergedEnv.version,
  };

  await repository.saveStateAsync(nextState);
  const syncedAt = new Date().toISOString();
  await repository.setMeta('last_synced_at', syncedAt);

  const remainingOutbox = await repository.getOutbox();

  return {
    nextState,
    conflicts: Array.from(conflictMap.values()),
    pushedCount,
    pulledCount,
    uploadedAttachments,
    downloadedAttachments,
    pendingOutboxCount: remainingOutbox.length,
    syncedAt,
  };
}

/**
 * Resolves a persisted SyncConflict according to explicit user choice:
 * - keep_local: pushes local version to cloud with bumped version
 * - keep_remote: applies cloud version locally
 * - keep_both: (for trades) keeps cloud version under original ID AND saves local copy as a new trade ID
 */
export async function applyConflictResolution(params: {
  conflict: SyncConflict;
  choice: ConflictResolutionChoice;
  userId: string;
  currentState: TradeRepositoryState;
  repository: ITradeRepository;
  transport: SyncTransport;
}): Promise<TradeRepositoryState> {
  const { conflict, choice, userId, currentState, repository, transport } = params;
  const now = new Date().toISOString();

  if (conflict.entityType === 'trade') {
    const localTrade = conflict.localVersion as Trade;
    const remoteTrade = conflict.remoteVersion as Trade;
    let nextTrades = currentState.trades.filter((t) => t.id !== conflict.entityId);

    if (choice === 'keep_local') {
      if (localTrade.deletedAt) {
        await transport.deleteTradeSoft(
          userId,
          conflict.entityId,
          now,
          Math.max(localTrade.version ?? 1, remoteTrade.version ?? 1) + 1
        );
        await repository.deleteBaseSnapshot(conflict.id);
      } else {
        const saved = await transport.upsertTrade(userId, {
          ...localTrade,
          version: Math.max(localTrade.version ?? 1, remoteTrade.version ?? 1) + 1,
          updatedAt: now,
          userId,
        });
        nextTrades = [saved, ...nextTrades];
        await repository.putBaseSnapshot({
          key: conflict.id,
          entityType: 'trade',
          entityId: saved.id,
          updatedAt: saved.updatedAt,
          version: saved.version ?? 1,
          contentHash: tradeContentFingerprint(saved),
        });
      }
    } else if (choice === 'keep_remote') {
      if (remoteTrade.deletedAt) {
        await repository.deleteBaseSnapshot(conflict.id);
      } else {
        nextTrades = [remoteTrade, ...nextTrades];
        await repository.putBaseSnapshot({
          key: conflict.id,
          entityType: 'trade',
          entityId: remoteTrade.id,
          updatedAt: remoteTrade.updatedAt,
          version: remoteTrade.version ?? 1,
          contentHash: tradeContentFingerprint(remoteTrade),
        });
      }
    } else {
      // keep_both: preserve remote under original ID AND save local as new separate trade
      const duplicateLocal: Trade = {
        ...localTrade,
        id: createId('tr'),
        summary: localTrade.summary
          ? `${localTrade.summary} (نسخة محلية محفوظة)`
          : 'نسخة محلية محفوظة عند حل التعارض',
        deletedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
        userId,
      };
      const savedCopy = await transport.upsertTrade(userId, duplicateLocal);
      if (!remoteTrade.deletedAt) {
        nextTrades = [savedCopy, remoteTrade, ...nextTrades];
        await repository.putBaseSnapshot({
          key: conflict.id,
          entityType: 'trade',
          entityId: remoteTrade.id,
          updatedAt: remoteTrade.updatedAt,
          version: remoteTrade.version ?? 1,
          contentHash: tradeContentFingerprint(remoteTrade),
        });
      } else {
        nextTrades = [savedCopy, ...nextTrades];
        await repository.deleteBaseSnapshot(conflict.id);
      }
      await repository.putBaseSnapshot({
        key: `trade:${savedCopy.id}`,
        entityType: 'trade',
        entityId: savedCopy.id,
        updatedAt: savedCopy.updatedAt,
        version: savedCopy.version ?? 1,
        contentHash: tradeContentFingerprint(savedCopy),
      });
    }

    await repository.deleteConflict(conflict.id);
    const nextState: TradeRepositoryState = { ...currentState, trades: nextTrades };
    await repository.saveStateAsync(nextState);
    return nextState;
  }

  if (conflict.entityType === 'daily_note') {
    const localNote = conflict.localVersion as DailyJournalEntry;
    const remoteNote = conflict.remoteVersion as DailyJournalEntry;
    const chosen = choice === 'keep_remote' ? remoteNote : localNote;
    const saved =
      choice === 'keep_remote'
        ? remoteNote
        : await transport.upsertDailyNote(userId, {
            ...chosen,
            version: Math.max(localNote.version ?? 1, remoteNote.version ?? 1) + 1,
            updatedAt: now,
          });
    await repository.putBaseSnapshot({
      key: conflict.id,
      entityType: 'daily_note',
      entityId: conflict.entityId,
      updatedAt: saved.updatedAt,
      version: saved.version ?? 1,
      contentHash: noteContentFingerprint(saved),
    });
    await repository.deleteConflict(conflict.id);
    const nextState: TradeRepositoryState = {
      ...currentState,
      dailyNotes: { ...currentState.dailyNotes, [conflict.entityId]: saved },
    };
    await repository.saveStateAsync(nextState);
    return nextState;
  }

  // settings conflict
  const localEnv = conflict.localVersion as SettingsSyncEnvelope;
  const remoteEnv = conflict.remoteVersion as SettingsSyncEnvelope;
  const saved =
    choice === 'keep_remote'
      ? remoteEnv
      : await transport.upsertSettings(userId, {
          ...localEnv,
          version: Math.max(localEnv.version, remoteEnv.version) + 1,
          updatedAt: now,
        });
  await repository.putBaseSnapshot({
    key: conflict.id,
    entityType: 'settings',
    entityId: 'account',
    updatedAt: saved.updatedAt,
    version: saved.version,
    contentHash: settingsContentFingerprint(saved),
  });
  await repository.deleteConflict(conflict.id);
  const nextState: TradeRepositoryState = {
    ...currentState,
    settings: saved.settings,
    strategies: saved.strategies,
    markets: saved.markets,
    settingsUpdatedAt: saved.updatedAt,
    settingsVersion: saved.version,
  };
  await repository.saveStateAsync(nextState);
  return nextState;
}
