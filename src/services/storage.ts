import type {
  AccountSettings,
  BackupPayload,
  DailyJournalEntry,
  ITradeRepository,
  MarketDefinition,
  SafetySnapshot,
  StorageLoadResult,
  StrategyDefinition,
  SyncBaseSnapshot,
  SyncConflict,
  SyncOutboxItem,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';

export const LEGACY_STORAGE_KEY = 'tradelog_state_v1';
export const LEGACY_MEDIA_DB_NAME = 'tradelog_media_db';

export const DB_NAME = 'tradelog_db';
export const DB_VERSION = 2;

const STORE_STATE = 'state';
const STORE_TRADES = 'trades';
const STORE_ATTACHMENTS = 'attachments';
const STORE_OUTBOX = 'outbox';
const STORE_BASE_SNAPSHOTS = 'sync_base';
const STORE_CONFLICTS = 'conflicts';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_META = 'meta';

const STATE_KEY_CURRENT = 'current_state';
const STATE_KEY_PREV = 'previous_state';
const MAX_SNAPSHOTS = 10;

interface StoredStateRecord {
  key: string;
  updatedAt: string;
  state: {
    strategies: StrategyDefinition[];
    markets: MarketDefinition[];
    settings: AccountSettings;
    dailyNotes: Record<string, DailyJournalEntry>;
    settingsUpdatedAt?: string;
    settingsVersion?: number;
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openTradeLogDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('المتصفح الحالي لا يدعم IndexedDB لتخزين البيانات محلياً.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_TRADES)) {
        const trades = db.createObjectStore(STORE_TRADES, { keyPath: 'id' });
        trades.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        const att = db.createObjectStore(STORE_ATTACHMENTS, { keyPath: 'id' });
        att.createIndex('by_trade', 'tradeId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
        outbox.createIndex('by_created', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BASE_SNAPSHOTS)) {
        db.createObjectStore(STORE_BASE_SNAPSHOTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_CONFLICTS)) {
        db.createObjectStore(STORE_CONFLICTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snaps = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        snaps.createIndex('by_created', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('تعذر فتح قاعدة البيانات المحلية IndexedDB.'));
    };

    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('قاعدة البيانات المحلية محجوزة بواسطة تبويب آخر. أغلق التبويبات الأخرى ثم أعد المحاولة.'));
    };
  });

  return dbPromise;
}

/** Used in automated tests to reset cached IDB handle cleanly between test cases */
export async function resetDbConnectionForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // ignore
    }
    dbPromise = null;
  }
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('فشلت عملية قاعدة البيانات المحلية.'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('فشل حفظ التغييرات داخل المعاملة المحلية.'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء معاملة التخزين المحلية.'));
  });
}

function readLegacyMediaAttachments(): Promise<TradeAttachment[]> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve([]);
      return;
    }
    let existed = true;
    const req = indexedDB.open(LEGACY_MEDIA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      existed = false;
      // Abort creation if the legacy DB didn't exist at all
      req.transaction?.abort();
    };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      if (!existed || !db.objectStoreNames.contains('attachments')) {
        db.close();
        resolve([]);
        return;
      }
      try {
        const tx = db.transaction('attachments', 'readonly');
        const getReq = tx.objectStore('attachments').getAll();
        getReq.onsuccess = () => {
          const rows = (getReq.result as TradeAttachment[]) || [];
          db.close();
          resolve(rows);
        };
        getReq.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    };
  });
}

function validateLoadedStateObject(parsed: unknown): TradeRepositoryState {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('بنية البيانات المحفوظة غير صالحة (ليست كائناً).');
  }
  const obj = parsed as Partial<TradeRepositoryState>;
  if (!Array.isArray(obj.trades)) {
    throw new Error('قائمة الصفقات مفقودة أو تالفة في التخزين المحلي.');
  }
  for (let i = 0; i < obj.trades.length; i++) {
    const t = obj.trades[i];
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !t.id) {
      throw new Error(`الصفقة رقم ${i + 1} تالفة أو تفتقد المعرف الفريد.`);
    }
  }
  const strategies: StrategyDefinition[] =
    Array.isArray(obj.strategies) && obj.strategies.length > 0
      ? obj.strategies
      : DEFAULT_STRATEGIES;
  const markets: MarketDefinition[] =
    Array.isArray(obj.markets) && obj.markets.length > 0
      ? obj.markets
      : DEFAULT_MARKETS;
  const settings: AccountSettings = {
    ...DEFAULT_SETTINGS,
    ...(obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
  };
  const dailyNotes: Record<string, DailyJournalEntry> =
    obj.dailyNotes && typeof obj.dailyNotes === 'object' && !Array.isArray(obj.dailyNotes)
      ? obj.dailyNotes
      : {};

  return {
    trades: obj.trades,
    strategies,
    markets,
    settings,
    dailyNotes,
    settingsUpdatedAt: obj.settingsUpdatedAt,
    settingsVersion: obj.settingsVersion ?? 1,
  };
}

class SafeIndexedDbRepository implements ITradeRepository {
  readLegacyRawLocalStorage(): string | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(LEGACY_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async loadStateAsync(): Promise<StorageLoadResult> {
    let db: IDBDatabase;
    try {
      db = await openTradeLogDB();
    } catch (err) {
      return {
        status: 'error',
        state: null,
        source: 'indexeddb',
        error: err instanceof Error ? err.message : 'تعذر فتح قاعدة البيانات المحلية.',
        rawPreservedData: this.readLegacyRawLocalStorage(),
      };
    }

    // 1. Try reading from IndexedDB v2 first
    try {
      const tx = db.transaction([STORE_STATE, STORE_TRADES], 'readonly');
      const [currentRec, trades] = await Promise.all([
        idbRequest<StoredStateRecord | undefined>(tx.objectStore(STORE_STATE).get(STATE_KEY_CURRENT)),
        idbRequest<Trade[]>(tx.objectStore(STORE_TRADES).getAll()),
      ]);

      if (currentRec && currentRec.state) {
        const reconstructed = validateLoadedStateObject({
          ...currentRec.state,
          trades: Array.isArray(trades) ? trades : [],
        });
        return {
          status: 'ok',
          state: reconstructed,
          source: 'indexeddb',
        };
      }
    } catch (err) {
      // Do NOT fall back to sample data on read/corruption failure!
      return {
        status: 'error',
        state: null,
        source: 'indexeddb',
        error:
          err instanceof Error
            ? `تعذر قراءة البيانات من التخزين المحلي: ${err.message}`
            : 'تعذر قراءة البيانات من التخزين المحلي.',
        rawPreservedData: this.readLegacyRawLocalStorage(),
      };
    }

    // 2. IndexedDB is empty: check legacy localStorage WITHOUT deleting it!
    const rawLegacy = this.readLegacyRawLocalStorage();
    if (rawLegacy !== null) {
      try {
        const parsed = JSON.parse(rawLegacy);
        const migratedState = validateLoadedStateObject(parsed);
        const legacyAttachments = await readLegacyMediaAttachments();

        // Save pre-migration snapshot inside IndexedDB AND write migrated state atomically
        const backupPayload: BackupPayload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          app: 'TradeLog',
          settings: migratedState.settings,
          markets: migratedState.markets,
          strategies: migratedState.strategies,
          trades: migratedState.trades,
          dailyNotes: migratedState.dailyNotes,
          attachments: legacyAttachments,
        };
        await this.saveSnapshot({
          id: `snap_migration_${Date.now().toString(36)}`,
          reason: 'pre_migration',
          createdAt: new Date().toISOString(),
          label: 'نسخة تلقائية قبل الترحيل من LocalStorage إلى IndexedDB',
          summary: {
            tradesCount: migratedState.trades.length,
            dailyNotesCount: Object.keys(migratedState.dailyNotes).length,
            attachmentsCount: legacyAttachments.length,
          },
          payload: backupPayload,
        });

        await this.saveStateAsync(migratedState);

        // Migrate any existing attachments from legacy tradelog_media_db non-destructively
        if (legacyAttachments.length > 0) {
          const attTx = db.transaction([STORE_ATTACHMENTS], 'readwrite');
          const attStore = attTx.objectStore(STORE_ATTACHMENTS);
          for (const att of legacyAttachments) {
            if (att && att.id) {
              attStore.put({
                ...att,
                syncStatus: att.syncStatus ?? 'local_only',
              });
            }
          }
          await txComplete(attTx);
        }

        // NOTE: Legacy localStorage key is intentionally preserved as safety fallback!
        return {
          status: 'ok',
          state: migratedState,
          source: 'legacy_localstorage',
          migratedFromLegacy: true,
        };
      } catch (err) {
        // CRITICAL: Never replace corrupted user data with sample data!
        return {
          status: 'error',
          state: null,
          source: 'legacy_localstorage',
          error:
            err instanceof Error
              ? `البيانات المحفوظة مسبقاً تالفة أو غير قابلة للقراءة (${err.message}). تم إيقاف الحفظ التلقائي لحماية بياناتك الأصلية.`
              : 'تعذر تحليل البيانات المحفوظة مسبقاً. تم إيقاف الحفظ التلقائي لحماية بياناتك الأصلية.',
          rawPreservedData: rawLegacy,
        };
      }
    }

    // 3. Truly fresh empty installation (never stored anything in IDB or localStorage)
    return {
      status: 'empty',
      state: null,
      source: 'none',
    };
  }

  async saveStateAsync(state: TradeRepositoryState): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_STATE, STORE_TRADES], 'readwrite');
    const stateStore = tx.objectStore(STORE_STATE);
    const tradesStore = tx.objectStore(STORE_TRADES);

    // Keep previous state metadata record inside IDB before overwriting
    const existing = await idbRequest<StoredStateRecord | undefined>(
      stateStore.get(STATE_KEY_CURRENT)
    );
    if (existing) {
      stateStore.put({
        ...existing,
        key: STATE_KEY_PREV,
      });
    }

    const now = new Date().toISOString();
    stateStore.put({
      key: STATE_KEY_CURRENT,
      updatedAt: now,
      state: {
        strategies: state.strategies,
        markets: state.markets,
        settings: state.settings,
        dailyNotes: state.dailyNotes,
        settingsUpdatedAt: state.settingsUpdatedAt ?? now,
        settingsVersion: state.settingsVersion ?? 1,
      },
    } satisfies StoredStateRecord);

    // Sync trades store atomically inside the SAME transaction
    const existingKeys = await idbRequest<IDBValidKey[]>(tradesStore.getAllKeys());
    const incomingIds = new Set(state.trades.map((t) => t.id));
    for (const key of existingKeys) {
      if (!incomingIds.has(String(key))) {
        tradesStore.delete(key);
      }
    }
    for (const trade of state.trades) {
      tradesStore.put(trade);
    }

    await txComplete(tx);
  }

  async saveAttachment(attachment: TradeAttachment): Promise<void> {
    if (!attachment || !attachment.id || !attachment.tradeId) {
      throw new Error('بيانات المرفق غير مكتملة ولا يمكن حفظها.');
    }
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readwrite');
    tx.objectStore(STORE_ATTACHMENTS).put({
      ...attachment,
      updatedAt: attachment.updatedAt ?? new Date().toISOString(),
    });
    await txComplete(tx);
  }

  async getAttachmentsForTrade(tradeId: string): Promise<TradeAttachment[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readonly');
    const index = tx.objectStore(STORE_ATTACHMENTS).index('by_trade');
    const rows = (await idbRequest<TradeAttachment[]>(index.getAll(tradeId))) || [];
    return rows
      .filter((a) => !a.deletedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getAllAttachments(): Promise<TradeAttachment[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readonly');
    const rows = (await idbRequest<TradeAttachment[]>(tx.objectStore(STORE_ATTACHMENTS).getAll())) || [];
    return rows
      .filter((a) => !a.deletedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteAttachment(attachmentId: string): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readwrite');
    tx.objectStore(STORE_ATTACHMENTS).delete(attachmentId);
    await txComplete(tx);
  }

  /** Atomic replacement inside ONE IndexedDB transaction — if anything fails, nothing is wiped! */
  async replaceAttachmentsAtomically(attachments: TradeAttachment[]): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readwrite');
    const store = tx.objectStore(STORE_ATTACHMENTS);
    store.clear();
    for (const att of attachments) {
      if (att && att.id && att.tradeId) {
        store.put(att);
      }
    }
    await txComplete(tx);
  }

  async clearAllAttachments(): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_ATTACHMENTS], 'readwrite');
    tx.objectStore(STORE_ATTACHMENTS).clear();
    await txComplete(tx);
  }

  // ===== Offline Sync Outbox =====
  async getOutbox(): Promise<SyncOutboxItem[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_OUTBOX], 'readonly');
    const rows = (await idbRequest<SyncOutboxItem[]>(tx.objectStore(STORE_OUTBOX).getAll())) || [];
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async putOutboxItem(item: SyncOutboxItem): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_OUTBOX], 'readwrite');
    tx.objectStore(STORE_OUTBOX).put(item);
    await txComplete(tx);
  }

  async deleteOutboxItem(id: string): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_OUTBOX], 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(id);
    await txComplete(tx);
  }

  async clearOutbox(): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_OUTBOX], 'readwrite');
    tx.objectStore(STORE_OUTBOX).clear();
    await txComplete(tx);
  }

  // ===== Base Snapshots for 3-way conflict detection =====
  async getBaseSnapshot(key: string): Promise<SyncBaseSnapshot | null> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_BASE_SNAPSHOTS], 'readonly');
    const rec = await idbRequest<SyncBaseSnapshot | undefined>(
      tx.objectStore(STORE_BASE_SNAPSHOTS).get(key)
    );
    return rec ?? null;
  }

  async getAllBaseSnapshots(): Promise<SyncBaseSnapshot[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_BASE_SNAPSHOTS], 'readonly');
    return (await idbRequest<SyncBaseSnapshot[]>(tx.objectStore(STORE_BASE_SNAPSHOTS).getAll())) || [];
  }

  async putBaseSnapshot(snapshot: SyncBaseSnapshot): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_BASE_SNAPSHOTS], 'readwrite');
    tx.objectStore(STORE_BASE_SNAPSHOTS).put(snapshot);
    await txComplete(tx);
  }

  async deleteBaseSnapshot(key: string): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_BASE_SNAPSHOTS], 'readwrite');
    tx.objectStore(STORE_BASE_SNAPSHOTS).delete(key);
    await txComplete(tx);
  }

  async clearBaseSnapshots(): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_BASE_SNAPSHOTS], 'readwrite');
    tx.objectStore(STORE_BASE_SNAPSHOTS).clear();
    await txComplete(tx);
  }

  // ===== Persisted Conflicts =====
  async getConflicts(): Promise<SyncConflict[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_CONFLICTS], 'readonly');
    const rows = (await idbRequest<SyncConflict[]>(tx.objectStore(STORE_CONFLICTS).getAll())) || [];
    return rows.sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  }

  async putConflict(conflict: SyncConflict): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_CONFLICTS], 'readwrite');
    tx.objectStore(STORE_CONFLICTS).put(conflict);
    await txComplete(tx);
  }

  async deleteConflict(conflictId: string): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_CONFLICTS], 'readwrite');
    tx.objectStore(STORE_CONFLICTS).delete(conflictId);
    await txComplete(tx);
  }

  async clearConflicts(): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_CONFLICTS], 'readwrite');
    tx.objectStore(STORE_CONFLICTS).clear();
    await txComplete(tx);
  }

  // ===== Safety Snapshots =====
  async saveSnapshot(snapshot: SafetySnapshot): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_SNAPSHOTS], 'readwrite');
    const store = tx.objectStore(STORE_SNAPSHOTS);
    store.put(snapshot);

    const all = (await idbRequest<SafetySnapshot[]>(store.getAll())) || [];
    all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (all.length > MAX_SNAPSHOTS) {
      for (const old of all.slice(MAX_SNAPSHOTS)) {
        store.delete(old.id);
      }
    }
    await txComplete(tx);
  }

  async listSnapshots(): Promise<SafetySnapshot[]> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_SNAPSHOTS], 'readonly');
    const all = (await idbRequest<SafetySnapshot[]>(tx.objectStore(STORE_SNAPSHOTS).getAll())) || [];
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async deleteSnapshot(snapshotId: string): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_SNAPSHOTS], 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).delete(snapshotId);
    await txComplete(tx);
  }

  // ===== Meta KV =====
  async getMeta<T = unknown>(key: string): Promise<T | null> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_META], 'readonly');
    const rec = await idbRequest<{ key: string; value: T } | undefined>(
      tx.objectStore(STORE_META).get(key)
    );
    return rec ? rec.value : null;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    const db = await openTradeLogDB();
    const tx = db.transaction([STORE_META], 'readwrite');
    tx.objectStore(STORE_META).put({ key, value });
    await txComplete(tx);
  }

  async requestPersistentStorage(): Promise<boolean> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
        return await navigator.storage.persist();
      }
      return false;
    } catch {
      return false;
    }
  }
}

export const tradeRepository: ITradeRepository = new SafeIndexedDbRepository();
