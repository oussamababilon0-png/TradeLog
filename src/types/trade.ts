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

export interface TradeAttachment {
  id: string;
  tradeId: string;
  name: string;
  tag: AttachmentTag;
  caption?: string;
  mimeType: string;
  size: number;
  createdAt: string;
  /** Data URL stored in IndexedDB (not embedded in localStorage metadata) */
  dataUrl?: string;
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
  /** Attachment metadata (full image payloads live in IndexedDB) */
  attachmentIds: string[];
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface DailyJournalEntry {
  date: string; // YYYY-MM-DD
  note: string;
  biasNote?: string;
  mood?: string;
  updatedAt: string;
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

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings: AccountSettings;
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  trades: Trade[];
  dailyNotes: Record<string, DailyJournalEntry>;
  /** Optional embedded attachments for full portable backup */
  attachments?: TradeAttachment[];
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
}

/**
 * Extensible repository interface:
 * Currently backed by LocalStorage + IndexedDB (for images).
 * Can later be swapped with a Supabase / REST / GraphQL adapter
 * without changing UI or analytics modules.
 */
export interface ITradeRepository {
  loadState(): TradeRepositoryState;
  saveState(state: TradeRepositoryState): void;
  saveAttachment(attachment: TradeAttachment): Promise<void>;
  getAttachmentsForTrade(tradeId: string): Promise<TradeAttachment[]>;
  getAllAttachments(): Promise<TradeAttachment[]>;
  deleteAttachment(attachmentId: string): Promise<void>;
  clearAllAttachments(): Promise<void>;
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
