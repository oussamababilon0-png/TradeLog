export type TradeMode = 'live' | 'backtest';
export type ModeFilter = 'all' | 'live' | 'backtest' | 'needs_review';

export type TradeDirection = 'long' | 'short';
export type TradeOutcome = 'win' | 'loss' | 'breakeven' | 'pending';
export type ReviewStatus = 'pending' | 'reviewed';

export type MarketCategory = 'index_cfd' | 'index_futures' | 'metal' | 'forex' | 'other';

export interface MarketDefinition {
  id: string;
  symbol: string;
  label: string;
  shortLabel: string;
  category: MarketCategory;
  categoryLabel: string;
  /** Extensible fields for future position sizing / automated broker imports */
  precision?: number;
  isDefault?: boolean;
}

export type SessionId = 'asia' | 'london' | 'ny_am' | 'ny_pm' | 'off_session';

export interface SessionDefinition {
  id: SessionId;
  name: string;
  enName: string;
  windowLabel: string;
}

export interface StrategyDefinition {
  id: string;
  name: string;
  description?: string;
  color: string;
}

export type SetupGrade = 'A+' | 'A' | 'B' | 'C';
export type BiasDirection = 'bullish' | 'bearish' | 'neutral';

export type AttachmentTag = 'htf' | 'ltf' | 'before' | 'after' | 'markup';
export type AttachmentSyncStatus = 'local_only' | 'pending_upload' | 'synced' | 'error';

export interface TradeAttachment {
  id: string;
  tradeId: string;
  name: string;
  tag: AttachmentTag;
  caption?: string;
  mimeType: string;
  size: number;
  createdAt: string;
  updatedAt?: string;
  /** Data URL stored persistently in IndexedDB */
  dataUrl?: string;
  /** Path in private Supabase Storage bucket ({user_id}/{trade_id}/{id}.{ext}) */
  storagePath?: string | null;
  syncStatus?: AttachmentSyncStatus;
  deletedAt?: string | null;
}

export interface IctChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface IctReviewData {
  htfBias?: BiasDirection;
  ltfBias?: BiasDirection;
  killzone?: string;
  liquiditySweep?: string[];
  pdArrays?: string[];
  confirmations?: string[];
  smtDivergence?: boolean;
  smtNote?: string;
  newsImpact?: 'none' | 'low' | 'medium' | 'high';
  setupGrade?: SetupGrade;
  emotionBefore?: string;
  emotionAfter?: string;
  planFollowed?: boolean;
  checklist?: IctChecklistItem[];
  lessonLearned?: string;
  executionNote?: string;
}

export interface TradeExecutionDetails {
  entryPrice?: number | null;
  exitPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  positionSize?: number | null;
  commission?: number | null;
  entryTime?: string;
  exitTime?: string;
  timeframe?: string;
  riskPercent?: number | null;
}

export interface Trade {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Optional HH:mm */
  time?: string;
  mode: TradeMode;
  marketId: string;
  direction: TradeDirection;
  outcome: TradeOutcome;
  /** Optional numeric values — never forced on manual entry */
  pnl?: number | null;
  rMultiple?: number | null;
  session: SessionId;
  strategyId: string;
  reviewStatus: ReviewStatus;
  mistakes: string[];
  tags: string[];
  summary?: string;
  execution?: TradeExecutionDetails;
  ict: IctReviewData;
  /** Attachment metadata IDs (full image payloads live in IndexedDB + Supabase Storage) */
  attachmentIds: string[];
  createdAt: string;
  updatedAt: string;
  /** Optional sync & safety metadata (fully backward-compatible) */
  version?: number;
  deletedAt?: string | null;
  userId?: string | null;
  lastSyncedAt?: string | null;
  isSample?: boolean;
}

export interface DailyJournalEntry {
  date: string; // YYYY-MM-DD
  note: string;
  biasNote?: string;
  mood?: string;
  updatedAt: string;
  version?: number;
  deletedAt?: string | null;
}

export interface AccountSettings {
  accountName: string;
  startingBalance: number;
  currency: 'USD' | 'EUR';
  defaultRiskPercent: number;
  defaultMarketId: string;
  defaultMode: TradeMode;
  displayMetric: 'pnl' | 'r';
  showWeekendsInCalendar: boolean;
}

export interface SettingsSyncEnvelope {
  settings: AccountSettings;
  strategies: StrategyDefinition[];
  markets: MarketDefinition[];
  updatedAt: string;
  version: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app?: string;
  settings: AccountSettings;
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  trades: Trade[];
  dailyNotes: Record<string, DailyJournalEntry>;
  /** Optional embedded attachments for full portable backup */
  attachments?: TradeAttachment[];
}

export interface BackupSummary {
  version: number;
  exportedAt: string;
  tradesCount: number;
  liveCount: number;
  backtestCount: number;
  strategiesCount: number;
  marketsCount: number;
  dailyNotesCount: number;
  attachmentsCount: number;
}

export interface BackupValidationResult {
  valid: boolean;
  payload?: BackupPayload;
  errors: string[];
  warnings: string[];
  summary?: BackupSummary;
}

export interface SafetySnapshot {
  id: string;
  reason: 'pre_import' | 'pre_clear' | 'pre_sample_load' | 'manual' | 'pre_migration';
  createdAt: string;
  label: string;
  summary: {
    tradesCount: number;
    dailyNotesCount: number;
    attachmentsCount: number;
  };
  payload: BackupPayload;
}

export type ActiveView =
  | 'dashboard'
  | 'trades'
  | 'calendar'
  | 'analytics'
  | 'review'
  | 'settings';

export interface TradeRepositoryState {
  trades: Trade[];
  strategies: StrategyDefinition[];
  markets: MarketDefinition[];
  settings: AccountSettings;
  dailyNotes: Record<string, DailyJournalEntry>;
  settingsUpdatedAt?: string;
  settingsVersion?: number;
}

export type StorageLoadStatus = 'ok' | 'empty' | 'error';

export interface StorageLoadResult {
  status: StorageLoadStatus;
  state: TradeRepositoryState | null;
  source: 'indexeddb' | 'legacy_localstorage' | 'none';
  error?: string;
  /** Raw corrupted string kept intact when parsing fails so user can export/recover */
  rawPreservedData?: string | null;
  migratedFromLegacy?: boolean;
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error' | 'local_only';

export type SyncEntityType = 'trade' | 'daily_note' | 'settings' | 'attachment';

export interface SyncOutboxItem {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload?: unknown;
  baseUpdatedAt?: string | null;
  baseVersion?: number | null;
  createdAt: string;
  attempts: number;
  lastError?: string | null;
}

export interface SyncBaseSnapshot {
  key: string; // `${entityType}:${entityId}`
  entityType: SyncEntityType;
  entityId: string;
  updatedAt: string;
  version: number;
  contentHash: string;
}

export interface SyncConflict {
  id: string;
  entityType: 'trade' | 'daily_note' | 'settings';
  entityId: string;
  label: string;
  localVersion: unknown;
  remoteVersion: unknown;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  detectedAt: string;
  reason: string;
}

export type ConflictResolutionChoice = 'keep_local' | 'keep_remote' | 'keep_both';

export interface AuthUserSummary {
  id: string;
  email: string;
}

/**
 * Extensible repository interface backed by durable IndexedDB.
 * Cloud synchronization layers on top via SyncEngine & SupabaseSyncTransport.
 */
export interface ITradeRepository {
  loadStateAsync(): Promise<StorageLoadResult>;
  saveStateAsync(state: TradeRepositoryState): Promise<void>;
  /** Synchronous read only for legacy callers; returns null if unreadable. */
  readLegacyRawLocalStorage(): string | null;

  // Attachments
  saveAttachment(attachment: TradeAttachment): Promise<void>;
  getAttachmentsForTrade(tradeId: string): Promise<TradeAttachment[]>;
  getAllAttachments(): Promise<TradeAttachment[]>;
  deleteAttachment(attachmentId: string): Promise<void>;
  replaceAttachmentsAtomically(attachments: TradeAttachment[]): Promise<void>;
  clearAllAttachments(): Promise<void>;

  // Offline Sync Outbox
  getOutbox(): Promise<SyncOutboxItem[]>;
  putOutboxItem(item: SyncOutboxItem): Promise<void>;
  deleteOutboxItem(id: string): Promise<void>;
  clearOutbox(): Promise<void>;

  // Base Snapshots (for 3-way conflict detection)
  getBaseSnapshot(key: string): Promise<SyncBaseSnapshot | null>;
  getAllBaseSnapshots(): Promise<SyncBaseSnapshot[]>;
  putBaseSnapshot(snapshot: SyncBaseSnapshot): Promise<void>;
  deleteBaseSnapshot(key: string): Promise<void>;
  clearBaseSnapshots(): Promise<void>;

  // Unresolved Conflicts (persisted across reloads)
  getConflicts(): Promise<SyncConflict[]>;
  putConflict(conflict: SyncConflict): Promise<void>;
  deleteConflict(conflictId: string): Promise<void>;
  clearConflicts(): Promise<void>;

  // Safety Snapshots (automatic pre-import / pre-clear rollback points)
  saveSnapshot(snapshot: SafetySnapshot): Promise<void>;
  listSnapshots(): Promise<SafetySnapshot[]>;
  deleteSnapshot(snapshotId: string): Promise<void>;

  // Sync key-value metadata
  getMeta<T = unknown>(key: string): Promise<T | null>;
  setMeta(key: string, value: unknown): Promise<void>;

  requestPersistentStorage(): Promise<boolean>;
}

export interface PerformanceBucket {
  key: string;
  label: string;
  subLabel?: string;
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  netPnl: number;
  netR: number;
  avgR: number;
  profitFactor: number | null;
  expectancyPnl: number;
}
