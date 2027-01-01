import { Plus } from 'lucide-react';
import type { ActiveView, MarketDefinition, ModeFilter, SyncStatus } from '../../types/trade';
import { SyncStatusBadge } from '../cloud/SyncStatusBadge';

interface TopbarProps {
  activeView: ActiveView;
  modeFilter: ModeFilter;
  onModeFilterChange: (mode: ModeFilter) => void;
  marketFilter: string;
  onMarketFilterChange: (marketId: string) => void;
  markets: MarketDefinition[];
  displayMetric: 'pnl' | 'r';
  onToggleMetric: () => void;
  onNewTrade: () => void;
  syncStatus: SyncStatus;
  pendingOutboxCount: number;
  conflictCount: number;
  onOpenSyncModal: () => void;
}

const VIEW_TITLES: Record<ActiveView, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'لوحة التحكم',
    subtitle: 'منحنى نمو الحساب، الأداء الأسبوعي، ونظرة شاملة على التداول والباك تست',
  },
  trades: {
    title: 'سجل الصفقات',
    subtitle: 'إدارة مرنة للصفقات اليدوية والباك تست مع بحث وفلاتر متعددة',
  },
  calendar: {
    title: 'التقويم الشهري',
    subtitle: 'أيام التداول الرابحة والخاسرة مع تفاصيل يومية وملاحظات كاملة',
  },
  analytics: {
    title: 'التحليلات والأداء',
    subtitle: 'تحليل النتائج حسب جلسات التداول، الاستراتيجيات، أيام الأسبوع، والأخطاء',
  },
  review: {
    title: 'مراجعة ICT / SMC',
    subtitle: 'مراجعة تفصيلية للسيولة والنماذج وإرفاق الشارتات وتحليل الأخطاء',
  },
  settings: {
    title: 'الإعدادات والنسخ الاحتياطي',
    subtitle: 'تخصيص الحساب، الأسواق، الاستراتيجيات، وحفظ بياناتك محلياً',
  },
};

const MODE_OPTIONS: { id: ModeFilter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'live', label: 'حقيقي' },
  { id: 'backtest', label: 'باك تست' },
  { id: 'needs_review', label: 'للمراجعة' },
];

export function Topbar({
  activeView,
  modeFilter,
  onModeFilterChange,
  marketFilter,
  onMarketFilterChange,
  markets,
  displayMetric,
  onToggleMetric,
  onNewTrade,
  syncStatus,
  pendingOutboxCount,
  conflictCount,
  onOpenSyncModal,
}: TopbarProps) {
  const info = VIEW_TITLES[activeView];
  const showFilters = activeView !== 'settings';

  return (
    <header className="topbar">
      <div className="topbar-title-group">
        <div>
          <h1 className="topbar-title">{info.title}</h1>
          <p className="topbar-subtitle">{info.subtitle}</p>
        </div>
      </div>

      <div className="topbar-controls">
        {showFilters ? (
          <>
            <div className="segmented" role="tablist" aria-label="تصفية نوع الصفقات">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  id={`mode-filter-${opt.id}`}
                  type="button"
                  role="tab"
                  aria-selected={modeFilter === opt.id}
                  className={`seg-btn ${modeFilter === opt.id ? 'active-blue' : ''}`}
                  onClick={() => onModeFilterChange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              id="global-market-filter"
              className="select"
              aria-label="تصفية حسب السوق"
              style={{ width: 'auto', minWidth: 132, padding: '7px 10px 7px 28px', fontSize: '0.8rem' }}
              value={marketFilter}
              onChange={(e) => onMarketFilterChange(e.target.value)}
            >
              <option value="all">جميع الأسواق</option>
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                </option>
              ))}
            </select>

            <button
              id="toggle-metric-unit"
              type="button"
              className="btn btn-secondary btn-sm mono"
              onClick={onToggleMetric}
              title="التبديل بين عرض القيمة النقدية ومضاعف المخاطرة (R)"
            >
              {displayMetric === 'pnl' ? '$ P&L' : 'R-Mult'}
            </button>
          </>
        ) : null}

        <SyncStatusBadge
          status={syncStatus}
          pendingCount={pendingOutboxCount}
          conflictCount={conflictCount}
          onClick={onOpenSyncModal}
        />

        <button
          id="topbar-new-trade-btn"
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onNewTrade}
        >
          <Plus size={15} />
          صفقة جديدة
        </button>
      </div>
    </header>
  );
}
