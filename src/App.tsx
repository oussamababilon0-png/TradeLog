import { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, Info } from 'lucide-react';
import type { ActiveView, Trade } from './types/trade';
import { useTradeStore } from './hooks/useTradeStore';
import { buildDailyMap, computeOverviewMetrics } from './services/analytics';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { MobileNav } from './components/layout/MobileNav';
import { DashboardView } from './components/dashboard/DashboardView';
import { CalendarView } from './components/calendar/CalendarView';
import { DayDetailDrawer } from './components/calendar/DayDetailDrawer';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { TradesView } from './components/trades/TradesView';
import { ReviewQueueView } from './components/review/ReviewQueueView';
import { SettingsView } from './components/settings/SettingsView';
import { TradeFormModal } from './components/trades/TradeFormModal';
import { TradeReviewDrawer } from './components/trades/TradeReviewDrawer';
import { AuthModal } from './components/cloud/AuthModal';
import { ConflictResolutionModal } from './components/cloud/ConflictResolutionModal';
import { StorageErrorBanner } from './components/cloud/StorageErrorBanner';

export default function App() {
  const store = useTradeStore();
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [showNewTradeModal, setShowNewTradeModal] = useState(false);
  const [newTradeDate, setNewTradeDate] = useState<string | undefined>(undefined);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showConflictsModal, setShowConflictsModal] = useState(false);

  const overview = useMemo(
    () => computeOverviewMetrics(store.filteredTrades, store.settings.startingBalance),
    [store.filteredTrades, store.settings.startingBalance]
  );

  const allOverview = useMemo(
    () => computeOverviewMetrics(store.trades, store.settings.startingBalance),
    [store.trades, store.settings.startingBalance]
  );

  const dailyMap = useMemo(() => buildDailyMap(store.filteredTrades), [store.filteredTrades]);

  const selectedTrade = useMemo(
    () => (selectedTradeId ? store.trades.find((t) => t.id === selectedTradeId) ?? null : null),
    [selectedTradeId, store.trades]
  );

  const openNewTrade = (date?: string) => {
    setNewTradeDate(date);
    setShowNewTradeModal(true);
  };

  const handleSaveNewTrade = (trade: Trade, openReviewAfter = false) => {
    store.addTrade(trade);
    setShowNewTradeModal(false);
    setNewTradeDate(undefined);
    if (openReviewAfter) {
      setSelectedTradeId(trade.id);
    }
  };

  const handleSyncBadgeClick = () => {
    if (store.conflicts.length > 0) {
      setShowConflictsModal(true);
    } else {
      setShowAuthModal(true);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        onNewTrade={() => openNewTrade()}
        totalTrades={store.trades.length}
        pendingReviewCount={store.pendingReviewCount}
        currentEquity={store.settings.startingBalance + allOverview.netPnl}
        netPnl={overview.netPnl}
        currency={store.settings.currency}
      />

      <div className="main-area">
        <Topbar
          activeView={activeView}
          modeFilter={store.modeFilter}
          onModeFilterChange={store.setModeFilter}
          marketFilter={store.marketFilter}
          onMarketFilterChange={store.setMarketFilter}
          markets={store.markets}
          displayMetric={store.settings.displayMetric}
          onToggleMetric={() =>
            store.updateSettings({
              displayMetric: store.settings.displayMetric === 'pnl' ? 'r' : 'pnl',
            })
          }
          onNewTrade={() => openNewTrade()}
          syncStatus={store.syncStatus}
          pendingOutboxCount={store.pendingOutboxCount}
          conflictCount={store.conflicts.length}
          onOpenSyncModal={handleSyncBadgeClick}
        />

        <main className="page-content">
          {store.storageError ? (
            <StorageErrorBanner error={store.storageError} onRetry={() => void store.retryLoadStorage()} />
          ) : null}

          {store.saveError && !store.storageError ? (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--accent-loss-soft)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--accent-loss-text)',
                fontSize: '0.82rem',
              }}
            >
              {store.saveError}
            </div>
          ) : null}

          {activeView === 'dashboard' ? (
            <DashboardView
              trades={store.filteredTrades}
              markets={store.markets}
              strategies={store.strategies}
              settings={store.settings}
              onSelectDate={(d) => setSelectedDate(d)}
              onSelectTrade={(t) => setSelectedTradeId(t.id)}
              onNavigate={setActiveView}
            />
          ) : null}

          {activeView === 'trades' ? (
            <TradesView
              trades={store.filteredTrades}
              markets={store.markets}
              strategies={store.strategies}
              settings={store.settings}
              onSelectTrade={(t) => setSelectedTradeId(t.id)}
              onNewTrade={() => openNewTrade()}
            />
          ) : null}

          {activeView === 'calendar' ? (
            <div className="animate-fade">
              <CalendarView
                dailyMap={dailyMap}
                currency={store.settings.currency}
                displayMetric={store.settings.displayMetric}
                showWeekends={store.settings.showWeekendsInCalendar}
                onSelectDate={(d) => setSelectedDate(d)}
              />
            </div>
          ) : null}

          {activeView === 'analytics' ? (
            <AnalyticsView
              trades={store.filteredTrades}
              markets={store.markets}
              strategies={store.strategies}
              settings={store.settings}
            />
          ) : null}

          {activeView === 'review' ? (
            <ReviewQueueView
              trades={store.filteredTrades}
              markets={store.markets}
              strategies={store.strategies}
              settings={store.settings}
              onSelectTrade={(t) => setSelectedTradeId(t.id)}
            />
          ) : null}

          {activeView === 'settings' ? (
            <SettingsView
              state={store.state}
              hasSampleData={store.hasSampleData}
              snapshots={store.snapshots}
              supabaseConfig={store.supabaseConfig}
              user={store.user}
              syncStatus={store.syncStatus}
              syncError={store.syncError}
              lastSyncedAt={store.lastSyncedAt}
              pendingOutboxCount={store.pendingOutboxCount}
              conflictCount={store.conflicts.length}
              onUpdateSettings={store.updateSettings}
              onAddStrategy={store.addStrategy}
              onDeleteStrategy={store.deleteStrategy}
              onAddMarket={store.addMarket}
              onRestoreBackup={store.restoreBackup}
              onRestoreSnapshot={store.restoreSnapshot}
              onLoadSampleData={store.loadSampleData}
              onClearAllTrades={store.clearAllTrades}
              onOpenAuthModal={() => setShowAuthModal(true)}
              onOpenConflictsModal={() => setShowConflictsModal(true)}
              onSyncNow={() => void store.syncNow(false)}
              onNotify={store.showToast}
            />
          ) : null}
        </main>
      </div>

      <MobileNav
        activeView={activeView}
        onSelectView={setActiveView}
        pendingReviewCount={store.pendingReviewCount}
      />

      {showNewTradeModal ? (
        <TradeFormModal
          markets={store.markets}
          strategies={store.strategies}
          defaultMarketId={store.settings.defaultMarketId}
          defaultMode={store.modeFilter === 'backtest' ? 'backtest' : store.settings.defaultMode}
          defaultDate={newTradeDate}
          onClose={() => {
            setShowNewTradeModal(false);
            setNewTradeDate(undefined);
          }}
          onSave={handleSaveNewTrade}
        />
      ) : null}

      {selectedDate ? (
        <DayDetailDrawer
          dateStr={selectedDate}
          aggregate={dailyMap[selectedDate]}
          journalEntry={store.dailyNotes[selectedDate]}
          markets={store.markets}
          strategies={store.strategies}
          currency={store.settings.currency}
          onClose={() => setSelectedDate(null)}
          onSelectTrade={(trade) => {
            setSelectedTradeId(trade.id);
          }}
          onAddTradeForDate={(d) => {
            openNewTrade(d);
          }}
          onSaveDailyNote={store.saveDailyNote}
        />
      ) : null}

      {selectedTrade ? (
        <TradeReviewDrawer
          trade={selectedTrade}
          markets={store.markets}
          strategies={store.strategies}
          onClose={() => setSelectedTradeId(null)}
          onUpdate={(updated) => store.updateTrade(updated)}
          onDelete={(id) => store.deleteTrade(id)}
          onLoadAttachments={store.getAttachmentsForTrade}
          onSaveAttachment={store.saveAttachment}
          onDeleteAttachment={store.deleteAttachment}
          onNotify={store.showToast}
        />
      ) : null}

      {showAuthModal ? (
        <AuthModal
          configStatus={store.supabaseConfig}
          user={store.user}
          authLoading={store.authLoading}
          authError={store.authError}
          syncStatus={store.syncStatus}
          syncError={store.syncError}
          lastSyncedAt={store.lastSyncedAt}
          pendingOutboxCount={store.pendingOutboxCount}
          onClearError={() => store.setAuthError(null)}
          onSignIn={store.signIn}
          onSignUp={store.signUp}
          onSignOut={store.signOut}
          onSyncNow={() => void store.syncNow(false)}
          onClose={() => setShowAuthModal(false)}
        />
      ) : null}

      {showConflictsModal ? (
        <ConflictResolutionModal
          conflicts={store.conflicts}
          onResolve={store.resolveConflict}
          onClose={() => setShowConflictsModal(false)}
        />
      ) : null}

      {store.toast ? (
        <div className="toast" role="status" aria-live="polite">
          {store.toast.type === 'error' ? (
            <AlertOctagon size={16} className="text-loss" />
          ) : store.toast.type === 'info' ? (
            <Info size={16} className="text-info" />
          ) : (
            <CheckCircle2 size={16} className="text-win" />
          )}
          <span>{store.toast.message}</span>
        </div>
      ) : null}
    </div>
  );
}
