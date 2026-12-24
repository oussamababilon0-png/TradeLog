import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  Plus,
  Settings,
  TrendingUp,
} from 'lucide-react';
import type { ActiveView } from '../../types/trade';
import { formatCurrency } from '../../utils/format';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onNewTrade: () => void;
  totalTrades: number;
  pendingReviewCount: number;
  currentEquity: number;
  netPnl: number;
  currency: 'USD' | 'EUR';
}

export function Sidebar({
  activeView,
  onSelectView,
  onNewTrade,
  totalTrades,
  pendingReviewCount,
  currentEquity,
  netPnl,
  currency,
}: SidebarProps) {
  const navItems: {
    id: ActiveView;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    warn?: boolean;
  }[] = [
    { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard },
    { id: 'trades', label: 'سجل الصفقات', icon: ListChecks, badge: totalTrades },
    { id: 'calendar', label: 'التقويم الشهري', icon: CalendarDays },
    { id: 'analytics', label: 'التحليلات والأداء', icon: BarChart3 },
    {
      id: 'review',
      label: 'مراجعة ICT / SMC',
      icon: BookOpenCheck,
      badge: pendingReviewCount > 0 ? pendingReviewCount : undefined,
      warn: pendingReviewCount > 0,
    },
  ];

  return (
    <aside className="sidebar" aria-label="القائمة الجانبية">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          <TrendingUp size={19} strokeWidth={2.4} />
        </div>
        <div className="brand-text">
          <span className="brand-name">TradeLog</span>
          <span className="brand-sub">حقيقي • باك تست • مراجعة</span>
        </div>
      </div>

      <button
        id="sidebar-new-trade-btn"
        type="button"
        className="btn btn-primary sidebar-cta"
        onClick={onNewTrade}
      >
        <Plus size={16} />
        تسجيل صفقة سريعة
      </button>

      <nav className="sidebar-nav">
        <div className="nav-section-label">مساحة العمل</div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelectView(item.id)}
            >
              <span className="nav-item-main">
                <Icon size={17} />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined ? (
                <span className={`nav-badge ${item.warn ? 'warn' : ''}`}>{item.badge}</span>
              ) : null}
            </button>
          );
        })}

        <div className="nav-section-label" style={{ marginTop: 10 }}>
          النظام
        </div>
        <button
          id="nav-settings"
          type="button"
          className={`nav-item ${activeView === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectView('settings')}
        >
          <span className="nav-item-main">
            <Settings size={17} />
            <span>الإعدادات والنسخ</span>
          </span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className="account-pill">
          <span className="account-pill-label">رصيد الحساب التراكمي</span>
          <span className="account-pill-value">{formatCurrency(currentEquity, currency)}</span>
          <div className="account-pill-sub">
            <span>صافي الربح / الخسارة</span>
            <span className={`mono ${netPnl >= 0 ? 'text-win' : 'text-loss'}`}>
              {formatCurrency(netPnl, currency, { signed: true })}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
