import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccountSettings,
  AuthUserSummary,
  BackupPayload,
  ConflictResolutionChoice,
  DailyJournalEntry,
  MarketDefinition,
  ModeFilter,
  SafetySnapshot,
  StrategyDefinition,
  SyncConflict,
  SyncEntityType,
  SyncStatus,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';
import { tradeRepository } from '../services/storage';
import { createSafetySnapshot } from '../services/backup';
import { getSupabaseClient, getSupabaseConfigStatus } from '../services/supabaseClient';
import {
  applyConflictResolution,
  runCloudSync,
  SupabaseSyncTransport,
} from '../services/syncEngine';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';
import { SAMPLE_DAILY_NOTES, SAMPLE_TRADES } from '../data/seedData';
import { createId } from '../utils/format';

const EMPTY_FRESH_STATE: TradeRepositoryState = {
  trades: SAMPLE_TRADES,
  strategies: DEFAULT_STRATEGIES,
  markets: DEFAULT_MARKETS,
  settings: DEFAULT_SETTINGS,
  dailyNotes: SAMPLE_DAILY_NOTES,
  settingsUpdatedAt: new Date().toISOString(),
  settingsVersion: 1,
};

const SAFE_READONLY_STATE: TradeRepositoryState = {
  trades: [],
  strategies: DEFAULT_STRATEGIES,
  markets: DEFAULT_MARKETS,
  settings: DEFAULT_SETTINGS,
  dailyNotes: {},
};

export interface StorageErrorInfo {
  message: string;
  rawPreservedData?: string | null;
}

export function useTradeStore() {
  const [state, setState] = useState<TradeRepositoryState>(SAFE_READONLY_STATE);
  const [isLoaded, setIsLoaded] = useState(false);
  const [storageLocked, setStorageLocked] = useState(false);
  const [storageError, setStorageError] = useState<StorageErrorInfo | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<SafetySnapshot[]>([]);

  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [marketFilter, setMarketFilter] = useState<string>('all');
  const [toast, setToast] = useState<{
    message: string;
    type?: 'success' | 'info' | 'error';
  } | null>(null);

  // Cloud / Auth / Sync state
  const supabaseConfig = useMemo(() => getSupabaseConfigStatus(), []);
  const supabase = useMemo(() => getSupabaseClient(), []);
  const transport = useMemo(
    () => (supabase ? new SupabaseSyncTransport(supabase) : null),
    [supabase]
  );

  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'local_only'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);

  const stateRef = useRef<TradeRepositoryState>(state);
  const isSyncingRef = useRef(false);
  const userRef = useRef<AuthUserSummary | null>(user);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'info' | 'error' = 'success') => {
      setToast({ message, type });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.type === 'error' ? 5000 : 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshAuxData = useCallback(async () => {
    try {
      const [snaps, outbox, savedConflicts, lastSync] = await Promise.all([
        tradeRepository.listSnapshots(),
        tradeRepository.getOutbox(),
        tradeRepository.getConflicts(),
        tradeRepository.getMeta<string>('last_synced_at'),
      ]);
      setSnapshots(snaps);
      setPendingOutboxCount(outbox.length);
      setConflicts(savedConflicts);
      setLastSyncedAt(lastSync);
    } catch {
      // Keep UI responsive; primary load error already surfaced if IndexedDB failed
    }
  }, []);

  // Load state safely from IndexedDB (never replace corrupt data with sample data!)
  const loadLocalStorage = useCallback(async () => {
    const result = await tradeRepository.loadStateAsync();
    if (result.status === 'error') {
      setStorageLocked(true);
      setStorageError({
        message: result.error ?? 'تعذر تحميل البيانات المحلية. تم إيقاف الحفظ التلقائي لحماية بياناتك.',
        rawPreservedData: result.rawPreservedData,
      });
      setIsLoaded(true);
      return;
    }

    if (result.status === 'empty') {
      setState(EMPTY_FRESH_STATE);
      setStorageLocked(false);
      setStorageError(null);
      try {
        await tradeRepository.saveStateAsync(EMPTY_FRESH_STATE);
      } catch (err) {
        setSaveError(
          err instanceof Error ? `تعذر حفظ البيانات الأولية: ${err.message}` : 'تعذر الحفظ المحلي.'
        );
      }
      setIsLoaded(true);
      await refreshAuxData();
      return;
    }

    if (result.state) {
      setState(result.state);
      setStorageLocked(false);
      setStorageError(null);
      if (result.migratedFromLegacy) {
        showToast('تم ترحيل بياناتك بأمان إلى IndexedDB مع الاحتفاظ بالنسخة الأصلية', 'info');
      }
    }
    setIsLoaded(true);
    await refreshAuxData();
    void tradeRepository.requestPersistentStorage();
  }, [refreshAuxData, showToast]);

  useEffect(() => {
    void loadLocalStorage();
  }, [loadLocalStorage]);

  // Helper to persist state changes atomically & never overwrite when locked
  const persistStateNow = useCallback(
    async (nextState: TradeRepositoryState): Promise<boolean> => {
      if (storageLocked) {
        showToast('الحفظ التلقائي متوقف لحماية بياناتك الأصلية حتى تحل مشكلة التخزين', 'error');
        return false;
      }
      try {
        await tradeRepository.saveStateAsync(nextState);
        setSaveError(null);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? `فشل حفظ البيانات محلياً: ${err.message}`
            : 'فشل حفظ البيانات محلياً في IndexedDB.';
        setSaveError(msg);
        showToast(msg, 'error');
        return false;
      }
    },
    [storageLocked, showToast]
  );

  // Queue durable offline mutation for cloud sync
  const enqueueOutbox = useCallback(
    async (
      entityType: SyncEntityType,
      entityId: string,
      operation: 'upsert' | 'delete',
      payload?: unknown,
      baseUpdatedAt?: string | null,
      baseVersion?: number | null
    ) => {
      if (storageLocked) return;
      try {
        const existing = await tradeRepository.getOutbox();
        // Deduplicate pending item for the same entity while keeping the latest intent
        const same = existing.find(
          (i) => i.entityType === entityType && i.entityId === entityId
        );
        const item = {
          id: same?.id ?? createId('outbox'),
          entityType,
          entityId,
          operation,
          payload,
          baseUpdatedAt: same?.baseUpdatedAt ?? baseUpdatedAt ?? null,
          baseVersion: same?.baseVersion ?? baseVersion ?? null,
          createdAt: same?.createdAt ?? new Date().toISOString(),
          attempts: 0,
          lastError: null,
        };
        await tradeRepository.putOutboxItem(item);
        const updated = await tradeRepository.getOutbox();
        setPendingOutboxCount(updated.length);
      } catch (err) {
        console.error('Failed to enqueue sync outbox item:', err);
      }
    },
    [storageLocked]
  );

  // Cloud sync runner
  const syncNow = useCallback(
    async (silent = false) => {
      if (storageLocked) return;
      if (!transport || !userRef.current) {
        setSyncStatus(isOnline ? 'local_only' : 'offline');
        return;
      }
      if (!isOnline) {
        setSyncStatus('offline');
        if (!silent) showToast('أنت غير متصل بالإنترنت — ستُزامَن تغييراتك تلقائياً عند العودة', 'info');
        return;
      }
      if (isSyncingRef.current) return;

      isSyncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const result = await runCloudSync({
          userId: userRef.current.id,
          localState: stateRef.current,
          repository: tradeRepository,
          transport,
        });
        setState(result.nextState);
        setConflicts(result.conflicts);
        setPendingOutboxCount(result.pendingOutboxCount);
        setLastSyncedAt(result.syncedAt);
        setSyncStatus(result.conflicts.length > 0 ? 'error' : 'synced');

        if (result.conflicts.length > 0) {
          setSyncError(
            `يوجد ${result.conflicts.length} تعارض بيانات يحتاج قرارك قبل الاستبدال.`
          );
          if (!silent) {
            showToast(
              `تم رصد ${result.conflicts.length} تعارض في المزامنة — اختر النسخة الصحيحة من نافذة التعارضات`,
              'error'
            );
          }
        } else if (!silent) {
          const totalChanges =
            result.pushedCount +
            result.pulledCount +
            result.uploadedAttachments +
            result.downloadedAttachments;
          showToast(
            totalChanges > 0
              ? `تمت المزامنة بنجاح (رفع: ${result.pushedCount}، جلب: ${result.pulledCount}، صور: ${
                  result.uploadedAttachments + result.downloadedAttachments
                })`
              : 'بياناتك متزامنة ومحدّثة بالكامل'
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'تعذر الاتصال بقاعدة البيانات السحابية.';
        setSyncStatus('error');
        setSyncError(msg);
        if (!silent) {
          showToast(`فشلت المزامنة: ${msg}`, 'error');
        }
      } finally {
        isSyncingRef.current = false;
      }
    },
    [isOnline, showToast, storageLocked, transport]
  );

  // Supabase Auth session subscription
  useEffect(() => {
    if (!supabase) {
      setSyncStatus(isOnline ? 'local_only' : 'offline');
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
        return;
      }
      if (data.session?.user) {
        setUser({
          id: data.session.user.id,
          email: data.session.user.email ?? '',
        });
      } else {
        setUser(null);
        setSyncStatus(isOnline ? 'local_only' : 'offline');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        setUser({
          id: session.user.id,
          email: session.user.email ?? '',
        });
      } else {
        setUser(null);
        setSyncStatus(isOnline ? 'local_only' : 'offline');
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, isOnline]);

  // Trigger initial sync once local data + user session are both ready
  useEffect(() => {
    if (!isLoaded || storageLocked || !user || !transport) return;
    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }
    void syncNow(true);
  }, [isLoaded, storageLocked, user, transport, isOnline, syncNow]);

  // Online / Offline listeners + auto-sync on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (userRef.current && transport) {
        showToast('عاد الاتصال بالإنترنت — جارٍ مزامنة التغييرات المحفوظة', 'info');
        void syncNow(true);
      } else {
        setSyncStatus('local_only');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
      showToast('انقطع الإنترنت — التعديلات تُحفظ محلياً وستُزامَن لاحقاً', 'info');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast, syncNow, transport]);

  // Auth actions
  const signIn = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      if (!supabase) {
        setAuthError(supabaseConfig.error ?? 'إعدادات Supabase غير مهيأة بعد.');
        return false;
      }
      setAuthLoading(true);
      setAuthError(null);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setAuthError(error.message);
          return false;
        }
        if (data.user) {
          setUser({ id: data.user.id, email: data.user.email ?? email });
          showToast('تم تسجيل الدخول بنجاح — جارٍ مزامنة بياناتك');
        }
        return true;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'فشل تسجيل الدخول.');
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast, supabase, supabaseConfig.error]
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; needsEmailConfirm?: boolean }> => {
      if (!supabase) {
        setAuthError(supabaseConfig.error ?? 'إعدادات Supabase غير مهيأة بعد.');
        return { ok: false };
      }
      setAuthLoading(true);
      setAuthError(null);
      try {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) {
          setAuthError(error.message);
          return { ok: false };
        }
        if (data.session?.user) {
          setUser({ id: data.session.user.id, email: data.session.user.email ?? email });
          showToast('تم إنشاء الحساب وتسجيل الدخول بنجاح');
          return { ok: true, needsEmailConfirm: false };
        }
        showToast('تم إنشاء الحساب — تحقّق من بريدك الإلكتروني لتأكيد التسجيل', 'info');
        return { ok: true, needsEmailConfirm: true };
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'فشل إنشاء الحساب.');
        return { ok: false };
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast, supabase, supabaseConfig.error]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setAuthLoading(true);
    try {
      await supabase.auth.signOut();
      setUser(null);
      setSyncError(null);
      setSyncStatus(isOnline ? 'local_only' : 'offline');
      showToast('تم تسجيل الخروج (بياناتك المحلية ما زالت محفوظة بأمان)', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تسجيل الخروج', 'error');
    } finally {
      setAuthLoading(false);
    }
  }, [isOnline, showToast, supabase]);

  // Conflict resolution
  const resolveConflict = useCallback(
    async (conflictId: string, choice: ConflictResolutionChoice) => {
      const target = conflicts.find((c) => c.id === conflictId);
      if (!target || !transport || !userRef.current) return;
      setSyncStatus('syncing');
      try {
        const nextState = await applyConflictResolution({
          conflict: target,
          choice,
          userId: userRef.current.id,
          currentState: stateRef.current,
          repository: tradeRepository,
          transport,
        });
        setState(nextState);
        const remaining = await tradeRepository.getConflicts();
        setConflicts(remaining);
        setSyncStatus(remaining.length > 0 ? 'error' : 'synced');
        if (remaining.length === 0) setSyncError(null);
        showToast('تم حل التعارض وحفظ اختيارك بنجاح');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'فشل حل التعارض.';
        setSyncStatus('error');
        setSyncError(msg);
        showToast(msg, 'error');
      }
    },
    [conflicts, showToast, transport]
  );

  // ===== Trade & State Mutations (All atomic + durable outbox) =====
  const commitMutation = useCallback(
    async (nextState: TradeRepositoryState, onAfterLocalSave?: () => Promise<void>) => {
      setState(nextState);
      const ok = await persistStateNow(nextState);
      if (ok && onAfterLocalSave) {
        await onAfterLocalSave();
        if (userRef.current && transport && isOnline) {
          void syncNow(true);
        }
      }
      return ok;
    },
    [isOnline, persistStateNow, syncNow, transport]
  );

  const addTrade = useCallback(
    (trade: Trade) => {
      const now = new Date().toISOString();
      const enriched: Trade = {
        ...trade,
        createdAt: trade.createdAt || now,
        updatedAt: now,
        version: trade.version ?? 1,
        userId: userRef.current?.id ?? trade.userId ?? null,
        isSample: false,
      };
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        trades: [enriched, ...stateRef.current.trades],
      };
      void commitMutation(nextState, () =>
        enqueueOutbox('trade', enriched.id, 'upsert', enriched, null, null)
      ).then((ok) => {
        if (ok) showToast('تم حفظ الصفقة بنجاح');
      });
    },
    [commitMutation, enqueueOutbox, showToast]
  );

  const updateTrade = useCallback(
    (updated: Trade, silent = false) => {
      const existing = stateRef.current.trades.find((t) => t.id === updated.id);
      const now = new Date().toISOString();
      const enriched: Trade = {
        ...updated,
        updatedAt: now,
        version: Math.max(existing?.version ?? 1, updated.version ?? 1) + 1,
        isSample: false,
      };
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        trades: stateRef.current.trades.map((t) => (t.id === enriched.id ? enriched : t)),
      };
      void commitMutation(nextState, () =>
        enqueueOutbox(
          'trade',
          enriched.id,
          'upsert',
          enriched,
          existing?.updatedAt ?? null,
          existing?.version ?? null
        )
      ).then((ok) => {
        if (ok && !silent) showToast('تم تحديث الصفقة والمراجعة');
      });
    },
    [commitMutation, enqueueOutbox, showToast]
  );

  const deleteTrade = useCallback(
    async (tradeId: string) => {
      if (storageLocked) {
        showToast('الحفظ متوقف لحماية البيانات الأصلية', 'error');
        return;
      }
      const target = stateRef.current.trades.find((t) => t.id === tradeId);
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        trades: stateRef.current.trades.filter((t) => t.id !== tradeId),
      };
      const ok = await commitMutation(nextState, async () => {
        await enqueueOutbox(
          'trade',
          tradeId,
          'delete',
          { id: tradeId },
          target?.updatedAt ?? null,
          target?.version ?? null
        );
        if (target && target.attachmentIds.length > 0) {
          for (const attId of target.attachmentIds) {
            try {
              await tradeRepository.deleteAttachment(attId);
              await enqueueOutbox('attachment', attId, 'delete');
            } catch (err) {
              console.warn('Attachment cleanup warning:', err);
            }
          }
        }
      });
      if (ok) showToast('تم حذف الصفقة', 'info');
    },
    [commitMutation, enqueueOutbox, showToast, storageLocked]
  );

  const saveDailyNote = useCallback(
    (entry: DailyJournalEntry) => {
      const existing = stateRef.current.dailyNotes[entry.date];
      const enriched: DailyJournalEntry = {
        ...entry,
        updatedAt: new Date().toISOString(),
        version: (existing?.version ?? 0) + 1,
      };
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        dailyNotes: {
          ...stateRef.current.dailyNotes,
          [enriched.date]: enriched,
        },
      };
      void commitMutation(nextState, () =>
        enqueueOutbox(
          'daily_note',
          enriched.date,
          'upsert',
          enriched,
          existing?.updatedAt ?? null,
          existing?.version ?? null
        )
      ).then((ok) => {
        if (ok) showToast('تم حفظ ملاحظات اليوم');
      });
    },
    [commitMutation, enqueueOutbox, showToast]
  );

  const updateSettingsEnvelope = useCallback(
    (updater: (prev: TradeRepositoryState) => TradeRepositoryState, message?: string) => {
      const prev = stateRef.current;
      const now = new Date().toISOString();
      const updated = updater(prev);
      const nextState: TradeRepositoryState = {
        ...updated,
        settingsUpdatedAt: now,
        settingsVersion: (prev.settingsVersion ?? 0) + 1,
      };
      void commitMutation(nextState, () =>
        enqueueOutbox(
          'settings',
          'account',
          'upsert',
          {
            settings: nextState.settings,
            strategies: nextState.strategies,
            markets: nextState.markets,
            updatedAt: now,
            version: nextState.settingsVersion,
          },
          prev.settingsUpdatedAt ?? null,
          prev.settingsVersion ?? null
        )
      ).then((ok) => {
        if (ok && message) showToast(message);
      });
    },
    [commitMutation, enqueueOutbox, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AccountSettings>) => {
      updateSettingsEnvelope((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [updateSettingsEnvelope]
  );

  const addStrategy = useCallback(
    (strategy: StrategyDefinition) => {
      updateSettingsEnvelope(
        (prev) => ({ ...prev, strategies: [...prev.strategies, strategy] }),
        'تمت إضافة الاستراتيجية'
      );
    },
    [updateSettingsEnvelope]
  );

  const deleteStrategy = useCallback(
    (strategyId: string) => {
      updateSettingsEnvelope(
        (prev) => ({ ...prev, strategies: prev.strategies.filter((s) => s.id !== strategyId) }),
        'تم حذف الاستراتيجية'
      );
    },
    [updateSettingsEnvelope]
  );

  const addMarket = useCallback(
    (market: MarketDefinition) => {
      updateSettingsEnvelope(
        (prev) => ({ ...prev, markets: [...prev.markets, market] }),
        `تمت إضافة السوق ${market.shortLabel}`
      );
    },
    [updateSettingsEnvelope]
  );

  // Attachments via store (UI never accesses repository directly)
  const getAttachmentsForTrade = useCallback(async (tradeId: string): Promise<TradeAttachment[]> => {
    try {
      return await tradeRepository.getAttachmentsForTrade(tradeId);
    } catch (err) {
      showToast(
        err instanceof Error ? `تعذر قراءة الصور المرفقة: ${err.message}` : 'تعذر قراءة الصور المرفقة',
        'error'
      );
      throw err;
    }
  }, [showToast]);

  const saveAttachment = useCallback(
    async (attachment: TradeAttachment) => {
      if (storageLocked) {
        throw new Error('الحفظ متوقف مؤقتاً لحماية البيانات الأصلية.');
      }
      const enriched: TradeAttachment = {
        ...attachment,
        updatedAt: new Date().toISOString(),
        syncStatus: userRef.current ? 'pending_upload' : 'local_only',
      };
      await tradeRepository.saveAttachment(enriched);

      const existing = stateRef.current.trades.find((t) => t.id === attachment.tradeId);
      if (existing) {
        const nextTrade: Trade = {
          ...existing,
          attachmentIds: existing.attachmentIds.includes(attachment.id)
            ? existing.attachmentIds
            : [...existing.attachmentIds, attachment.id],
          updatedAt: new Date().toISOString(),
          version: (existing.version ?? 1) + 1,
          isSample: false,
        };
        const nextState: TradeRepositoryState = {
          ...stateRef.current,
          trades: stateRef.current.trades.map((t) => (t.id === nextTrade.id ? nextTrade : t)),
        };
        await commitMutation(nextState, async () => {
          await enqueueOutbox('attachment', enriched.id, 'upsert', { id: enriched.id });
          await enqueueOutbox('trade', nextTrade.id, 'upsert', nextTrade);
        });
      }
      showToast('تم حفظ الصورة المرفقة بأمان');
    },
    [commitMutation, enqueueOutbox, showToast, storageLocked]
  );

  const deleteAttachment = useCallback(
    async (tradeId: string, attachmentId: string) => {
      if (storageLocked) {
        throw new Error('الحفظ متوقف مؤقتاً لحماية البيانات الأصلية.');
      }
      await tradeRepository.deleteAttachment(attachmentId);
      const existing = stateRef.current.trades.find((t) => t.id === tradeId);
      if (existing) {
        const nextTrade: Trade = {
          ...existing,
          attachmentIds: existing.attachmentIds.filter((id) => id !== attachmentId),
          updatedAt: new Date().toISOString(),
          version: (existing.version ?? 1) + 1,
        };
        const nextState: TradeRepositoryState = {
          ...stateRef.current,
          trades: stateRef.current.trades.map((t) => (t.id === nextTrade.id ? nextTrade : t)),
        };
        await commitMutation(nextState, async () => {
          await enqueueOutbox('attachment', attachmentId, 'delete');
          await enqueueOutbox('trade', nextTrade.id, 'upsert', nextTrade);
        });
      }
      showToast('تم حذف الصورة', 'info');
    },
    [commitMutation, enqueueOutbox, showToast, storageLocked]
  );

  // Safe Backup Restore with automatic pre-import snapshot + atomic attachment replacement
  const restoreBackup = useCallback(
    async (payload: BackupPayload, mode: 'replace' | 'merge' = 'replace'): Promise<boolean> => {
      if (storageLocked) {
        showToast('أصلح خطأ التخزين المحلي أو صدّر البيانات الخام أولاً قبل الاستيراد', 'error');
        return false;
      }

      try {
        // 1. ALWAYS create an automatic safety snapshot BEFORE replacing or merging!
        await createSafetySnapshot(
          stateRef.current,
          'pre_import',
          mode === 'replace'
            ? 'نسخة تلقائية قبل استبدال البيانات بالاستيراد'
            : 'نسخة تلقائية قبل دمج نسخة احتياطية'
        );

        let nextState: TradeRepositoryState;
        if (mode === 'replace') {
          if (payload.attachments) {
            await tradeRepository.replaceAttachmentsAtomically(payload.attachments);
          }
          nextState = {
            trades: payload.trades.map((t) => ({ ...t, isSample: false })),
            strategies: payload.strategies.length > 0 ? payload.strategies : DEFAULT_STRATEGIES,
            markets: payload.markets.length > 0 ? payload.markets : DEFAULT_MARKETS,
            settings: { ...DEFAULT_SETTINGS, ...payload.settings },
            dailyNotes: payload.dailyNotes ?? {},
            settingsUpdatedAt: new Date().toISOString(),
            settingsVersion: (stateRef.current.settingsVersion ?? 1) + 1,
          };
        } else {
          // Safe merge by unique ID without wiping existing trades/attachments
          const tradeMap = new Map(stateRef.current.trades.map((t) => [t.id, t]));
          for (const incoming of payload.trades) {
            tradeMap.set(incoming.id, { ...incoming, isSample: false });
          }
          const stratMap = new Map(stateRef.current.strategies.map((s) => [s.id, s]));
          for (const s of payload.strategies) stratMap.set(s.id, s);
          const marketMap = new Map(stateRef.current.markets.map((m) => [m.id, m]));
          for (const m of payload.markets) marketMap.set(m.id, m);

          if (payload.attachments) {
            for (const att of payload.attachments) {
              await tradeRepository.saveAttachment(att);
            }
          }

          nextState = {
            trades: Array.from(tradeMap.values()),
            strategies: Array.from(stratMap.values()),
            markets: Array.from(marketMap.values()),
            settings: { ...DEFAULT_SETTINGS, ...stateRef.current.settings },
            dailyNotes: { ...stateRef.current.dailyNotes, ...(payload.dailyNotes ?? {}) },
            settingsUpdatedAt: new Date().toISOString(),
            settingsVersion: (stateRef.current.settingsVersion ?? 1) + 1,
          };
        }

        const ok = await persistStateNow(nextState);
        if (!ok) return false;
        setState(nextState);

        // Enqueue imported trades & attachments for cloud sync
        for (const t of nextState.trades) {
          await enqueueOutbox('trade', t.id, 'upsert', t);
        }
        await refreshAuxData();
        showToast(
          mode === 'replace'
            ? 'تمت استعادة النسخة الاحتياطية بنجاح (مع حفظ نسخة أمان تلقائية للبيانات السابقة)'
            : 'تم دمج النسخة الاحتياطية بنجاح دون حذف صفقاتك السابقة'
        );
        if (userRef.current && transport && isOnline) {
          void syncNow(true);
        }
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? `فشلت استعادة النسخة الاحتياطية (لم يتم المساس ببياناتك الحالية): ${err.message}`
            : 'فشلت استعادة النسخة الاحتياطية.';
        showToast(msg, 'error');
        return false;
      }
    },
    [enqueueOutbox, isOnline, persistStateNow, refreshAuxData, showToast, storageLocked, syncNow, transport]
  );

  const restoreSnapshot = useCallback(
    async (snapshot: SafetySnapshot): Promise<boolean> => {
      return restoreBackup(snapshot.payload, 'replace');
    },
    [restoreBackup]
  );

  const loadSampleData = useCallback(async () => {
    if (storageLocked) {
      showToast('الحفظ متوقف لحماية البيانات الأصلية', 'error');
      return;
    }
    try {
      if (stateRef.current.trades.length > 0) {
        await createSafetySnapshot(
          stateRef.current,
          'pre_sample_load',
          'نسخة تلقائية قبل تحميل البيانات التجريبية'
        );
      }
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        trades: SAMPLE_TRADES,
        dailyNotes: SAMPLE_DAILY_NOTES,
        strategies: stateRef.current.strategies.length
          ? stateRef.current.strategies
          : DEFAULT_STRATEGIES,
        markets: stateRef.current.markets.length ? stateRef.current.markets : DEFAULT_MARKETS,
      };
      const ok = await persistStateNow(nextState);
      if (!ok) return;
      setState(nextState);
      await refreshAuxData();
      showToast('تم تحميل البيانات التجريبية (مع حفظ نسخة أمان سابقة)');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحميل البيانات التجريبية', 'error');
    }
  }, [persistStateNow, refreshAuxData, showToast, storageLocked]);

  const clearAllTrades = useCallback(async () => {
    if (storageLocked) {
      showToast('الحفظ متوقف لحماية البيانات الأصلية', 'error');
      return;
    }
    try {
      if (stateRef.current.trades.length > 0) {
        await createSafetySnapshot(
          stateRef.current,
          'pre_clear',
          'نسخة تلقائية قبل مسح جميع الصفقات'
        );
      }
      const deletedIds = stateRef.current.trades.map((t) => t.id);
      await tradeRepository.clearAllAttachments();
      const nextState: TradeRepositoryState = {
        ...stateRef.current,
        trades: [],
        dailyNotes: {},
      };
      const ok = await persistStateNow(nextState);
      if (!ok) return;
      setState(nextState);
      for (const id of deletedIds) {
        await enqueueOutbox('trade', id, 'delete');
      }
      await refreshAuxData();
      showToast('تم مسح الصفقات للبدء من الصفر (مع حفظ نسخة أمان للاسترجاع)', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل مسح البيانات', 'error');
    }
  }, [enqueueOutbox, persistStateNow, refreshAuxData, showToast, storageLocked]);

  const filteredTrades = useMemo(() => {
    return state.trades.filter((t) => {
      if (modeFilter === 'live' && t.mode !== 'live') return false;
      if (modeFilter === 'backtest' && t.mode !== 'backtest') return false;
      if (modeFilter === 'needs_review' && t.reviewStatus !== 'pending') return false;
      if (marketFilter !== 'all' && t.marketId !== marketFilter) return false;
      return true;
    });
  }, [state.trades, modeFilter, marketFilter]);

  const hasSampleData = useMemo(() => state.trades.some((t) => t.isSample), [state.trades]);
  const pendingReviewCount = useMemo(
    () => state.trades.filter((t) => t.reviewStatus === 'pending').length,
    [state.trades]
  );

  return {
    state,
    isLoaded,
    storageLocked,
    storageError,
    saveError,
    retryLoadStorage: loadLocalStorage,
    snapshots,
    restoreSnapshot,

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
    getAttachmentsForTrade,
    saveAttachment,
    deleteAttachment,
    restoreBackup,
    loadSampleData,
    clearAllTrades,
    hasSampleData,
    pendingReviewCount,
    toast,
    showToast,

    // Cloud sync & Auth
    supabaseConfig,
    user,
    authLoading,
    authError,
    setAuthError,
    signIn,
    signUp,
    signOut,
    isOnline,
    syncStatus,
    syncError,
    lastSyncedAt,
    pendingOutboxCount,
    syncNow,
    conflicts,
    resolveConflict,
  };
}
