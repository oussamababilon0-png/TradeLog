import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccountSettings,
  BackupPayload,
  DailyJournalEntry,
  MarketDefinition,
  ModeFilter,
  StrategyDefinition,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { tradeRepository } from '../services/storage';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';
import { SAMPLE_DAILY_NOTES, SAMPLE_TRADES } from '../data/seedData';

export function useTradeStore() {
  const [state, setState] = useState<TradeRepositoryState>(() => tradeRepository.loadState());
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [marketFilter, setMarketFilter] = useState<string>('all');
  const [toast, setToast] = useState<{ message: string; type?: 'success' | 'info' | 'error' } | null>(null);

  useEffect(() => {
    tradeRepository.saveState(state);
  }, [state]);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredTrades = useMemo(() => {
    return state.trades.filter((t) => {
      if (modeFilter === 'live' && t.mode !== 'live') return false;
      if (modeFilter === 'backtest' && t.mode !== 'backtest') return false;
      if (modeFilter === 'needs_review' && t.reviewStatus !== 'pending') return false;
      if (marketFilter !== 'all' && t.marketId !== marketFilter) return false;
      return true;
    });
  }, [state.trades, modeFilter, marketFilter]);

  const addTrade = useCallback(
    (trade: Trade) => {
      setState((prev) => ({
        ...prev,
        trades: [trade, ...prev.trades],
      }));
      showToast('تم حفظ الصفقة بنجاح');
    },
    [showToast]
  );

  const updateTrade = useCallback(
    (updated: Trade, silent = false) => {
      setState((prev) => ({
        ...prev,
        trades: prev.trades.map((t) => (t.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : t)),
      }));
      if (!silent) showToast('تم تحديث الصفقة والمراجعة');
    },
    [showToast]
  );

  const deleteTrade = useCallback(
    async (tradeId: string) => {
      const target = state.trades.find((t) => t.id === tradeId);
      if (target && target.attachmentIds.length > 0) {
        for (const id of target.attachmentIds) {
          await tradeRepository.deleteAttachment(id);
        }
      }
      setState((prev) => ({
        ...prev,
        trades: prev.trades.filter((t) => t.id !== tradeId),
      }));
      showToast('تم حذف الصفقة', 'info');
    },
    [state.trades, showToast]
  );

  const saveDailyNote = useCallback(
    (entry: DailyJournalEntry) => {
      setState((prev) => ({
        ...prev,
        dailyNotes: {
          ...prev.dailyNotes,
          [entry.date]: entry,
        },
      }));
      showToast('تم حفظ ملاحظات اليوم');
    },
    [showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AccountSettings>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    []
  );

  const addStrategy = useCallback(
    (strategy: StrategyDefinition) => {
      setState((prev) => ({
        ...prev,
        strategies: [...prev.strategies, strategy],
      }));
      showToast('تمت إضافة الاستراتيجية');
    },
    [showToast]
  );

  const deleteStrategy = useCallback(
    (strategyId: string) => {
      setState((prev) => ({
        ...prev,
        strategies: prev.strategies.filter((s) => s.id !== strategyId),
      }));
      showToast('تم حذف الاستراتيجية', 'info');
    },
    [showToast]
  );

  const addMarket = useCallback(
    (market: MarketDefinition) => {
      setState((prev) => ({
        ...prev,
        markets: [...prev.markets, market],
      }));
      showToast(`تمت إضافة السوق ${market.shortLabel}`);
    },
    [showToast]
  );

  const saveAttachment = useCallback(async (attachment: TradeAttachment) => {
    await tradeRepository.saveAttachment(attachment);
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) =>
        t.id === attachment.tradeId && !t.attachmentIds.includes(attachment.id)
          ? {
              ...t,
              attachmentIds: [...t.attachmentIds, attachment.id],
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  }, []);

  const deleteAttachment = useCallback(async (tradeId: string, attachmentId: string) => {
    await tradeRepository.deleteAttachment(attachmentId);
    setState((prev) => ({
      ...prev,
      trades: prev.trades.map((t) =>
        t.id === tradeId
          ? {
              ...t,
              attachmentIds: t.attachmentIds.filter((id) => id !== attachmentId),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  }, []);

  const restoreBackup = useCallback(
    async (payload: BackupPayload) => {
      if (payload.attachments && payload.attachments.length > 0) {
        await tradeRepository.clearAllAttachments();
        for (const att of payload.attachments) {
          await tradeRepository.saveAttachment(att);
        }
      }
      setState({
        trades: payload.trades,
        strategies: payload.strategies.length > 0 ? payload.strategies : DEFAULT_STRATEGIES,
        markets: payload.markets.length > 0 ? payload.markets : DEFAULT_MARKETS,
        settings: { ...DEFAULT_SETTINGS, ...payload.settings },
        dailyNotes: payload.dailyNotes ?? {},
      });
      showToast('تمت استعادة النسخة الاحتياطية بنجاح');
    },
    [showToast]
  );

  const loadSampleData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      trades: SAMPLE_TRADES,
      dailyNotes: SAMPLE_DAILY_NOTES,
      strategies: prev.strategies.length ? prev.strategies : DEFAULT_STRATEGIES,
      markets: prev.markets.length ? prev.markets : DEFAULT_MARKETS,
    }));
    showToast('تم تحميل البيانات التجريبية');
  }, [showToast]);

  const clearAllTrades = useCallback(async () => {
    await tradeRepository.clearAllAttachments();
    setState((prev) => ({
      ...prev,
      trades: [],
      dailyNotes: {},
    }));
    showToast('تم مسح جميع الصفقات للبدء من الصفر', 'info');
  }, [showToast]);

  const hasSampleData = useMemo(() => state.trades.some((t) => t.isSample), [state.trades]);
  const pendingReviewCount = useMemo(
    () => state.trades.filter((t) => t.reviewStatus === 'pending').length,
    [state.trades]
  );

  return {
    state,
    trades: state.trades,
    filteredTrades,
    strategies: state.strategies,
    markets: state.markets,
    settings: state.settings,
    dailyNotes: state.dailyNotes,
    modeFilter,
    setModeFilter,
    marketFilter,
    setMarketFilter,
    addTrade,
    updateTrade,
    deleteTrade,
    saveDailyNote,
    updateSettings,
    addStrategy,
    deleteStrategy,
    addMarket,
    saveAttachment,
    deleteAttachment,
    restoreBackup,
    loadSampleData,
    clearAllTrades,
    hasSampleData,
    pendingReviewCount,
    toast,
    showToast,
  };
}
