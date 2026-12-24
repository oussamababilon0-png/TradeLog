import type {
  AccountSettings,
  DailyJournalEntry,
  ITradeRepository,
  MarketDefinition,
  StrategyDefinition,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';
import { SAMPLE_DAILY_NOTES, SAMPLE_TRADES } from '../data/seedData';

const STORAGE_KEY = 'tradelog_state_v1';
const DB_NAME = 'tradelog_media_db';
const DB_VERSION = 1;
const STORE_ATTACHMENTS = 'attachments';

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        const store = db.createObjectStore(STORE_ATTACHMENTS, { keyPath: 'id' });
        store.createIndex('by_trade', 'tradeId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

class LocalIndexedDbRepository implements ITradeRepository {
  private memoryAttachments = new Map<string, TradeAttachment>();

  loadState(): TradeRepositoryState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          trades: SAMPLE_TRADES,
          strategies: DEFAULT_STRATEGIES,
          markets: DEFAULT_MARKETS,
          settings: DEFAULT_SETTINGS,
          dailyNotes: SAMPLE_DAILY_NOTES,
        };
      }
      const parsed = JSON.parse(raw) as Partial<TradeRepositoryState>;
      const trades: Trade[] = Array.isArray(parsed.trades) ? parsed.trades : [];
      const strategies: StrategyDefinition[] =
        Array.isArray(parsed.strategies) && parsed.strategies.length > 0
          ? parsed.strategies
          : DEFAULT_STRATEGIES;
      const markets: MarketDefinition[] =
        Array.isArray(parsed.markets) && parsed.markets.length > 0
          ? parsed.markets
          : DEFAULT_MARKETS;
      const settings: AccountSettings = {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      };
      const dailyNotes: Record<string, DailyJournalEntry> = parsed.dailyNotes ?? {};

      return { trades, strategies, markets, settings, dailyNotes };
    } catch {
      return {
        trades: SAMPLE_TRADES,
        strategies: DEFAULT_STRATEGIES,
        markets: DEFAULT_MARKETS,
        settings: DEFAULT_SETTINGS,
        dailyNotes: SAMPLE_DAILY_NOTES,
      };
    }
  }

  saveState(state: TradeRepositoryState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Failed to persist TradeLog state:', err);
    }
  }

  async saveAttachment(attachment: TradeAttachment): Promise<void> {
    this.memoryAttachments.set(attachment.id, attachment);
    try {
      const db = await openMediaDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ATTACHMENTS, 'readwrite');
        tx.objectStore(STORE_ATTACHMENTS).put(attachment);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('IndexedDB unavailable; attachment held in session memory.', err);
    }
  }

  async getAttachmentsForTrade(tradeId: string): Promise<TradeAttachment[]> {
    try {
      const db = await openMediaDB();
      const rows = await new Promise<TradeAttachment[]>((resolve, reject) => {
        const tx = db.transaction(STORE_ATTACHMENTS, 'readonly');
        const index = tx.objectStore(STORE_ATTACHMENTS).index('by_trade');
        const req = index.getAll(tradeId);
        req.onsuccess = () => resolve((req.result as TradeAttachment[]) || []);
        req.onerror = () => reject(req.error);
      });
      return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    } catch {
      return Array.from(this.memoryAttachments.values())
        .filter((a) => a.tradeId === tradeId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
  }

  async getAllAttachments(): Promise<TradeAttachment[]> {
    try {
      const db = await openMediaDB();
      return await new Promise<TradeAttachment[]>((resolve, reject) => {
        const tx = db.transaction(STORE_ATTACHMENTS, 'readonly');
        const req = tx.objectStore(STORE_ATTACHMENTS).getAll();
        req.onsuccess = () => resolve((req.result as TradeAttachment[]) || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return Array.from(this.memoryAttachments.values());
    }
  }

  async deleteAttachment(attachmentId: string): Promise<void> {
    this.memoryAttachments.delete(attachmentId);
    try {
      const db = await openMediaDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ATTACHMENTS, 'readwrite');
        tx.objectStore(STORE_ATTACHMENTS).delete(attachmentId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // ignore fallback cleanup error
    }
  }

  async clearAllAttachments(): Promise<void> {
    this.memoryAttachments.clear();
    try {
      const db = await openMediaDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_ATTACHMENTS, 'readwrite');
        tx.objectStore(STORE_ATTACHMENTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // ignore
    }
  }
}

export const tradeRepository: ITradeRepository = new LocalIndexedDbRepository();
