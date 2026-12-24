import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  Settings,
} from 'lucide-react';
import type { ActiveView } from '../../types/trade';

interface MobileNavProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  pendingReviewCount: number;
}

export function MobileNav({ activeView, onSelectView, pendingReviewCount }: MobileNavProps) {
  const items: { id: ActiveView; label: string; icon: typeof LayoutDashboard; dot?: boolean }[] = [
    { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'trades', label: 'السجل', icon: ListChecks },
    { id: 'calendar', label: 'التقويم', icon: CalendarDays },
    { id: 'analytics', label: 'التحليل', icon: BarChart3 },
    { id: 'review', label: 'المراجعة', icon: BookOpenCheck, dot: pendingReviewCount > 0 },
    { id: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  return (
    <nav className="mobile-nav" aria-label="التنقل للهاتف">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeView === item.id ? 'active' : ''}`}
            onClick={() => onSelectView(item.id)}
          >
            {item.dot ? <span className="mobile-nav-dot" /> : null}
            <Icon size={18} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
