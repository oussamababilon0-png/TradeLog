import { AlertTriangle, Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
import type { SyncStatus } from '../../types/trade';

interface SyncStatusBadgeProps {
  status: SyncStatus;
  pendingCount: number;
  conflictCount: number;
  onClick: () => void;
}

export function SyncStatusBadge({
  status,
  pendingCount,
  conflictCount,
  onClick,
}: SyncStatusBadgeProps) {
  let cls = 'badge';
  let label = 'محلي فقط';
  let icon = <HardDrive size={12} />;

  if (conflictCount > 0) {
    cls = 'badge badge-loss';
    label = `${conflictCount} تعارض`;
    icon = <AlertTriangle size={12} />;
  } else if (status === 'syncing') {
    cls = 'badge badge-info';
    label = 'جارٍ المزامنة...';
    icon = <RefreshCw size={12} className="spin" />;
  } else if (status === 'synced') {
    cls = 'badge badge-win';
    label = 'متزامن';
    icon = <Cloud size={12} />;
  } else if (status === 'offline') {
    cls = 'badge badge-warn';
    label = pendingCount > 0 ? `غير متصل (${pendingCount})` : 'غير متصل';
    icon = <CloudOff size={12} />;
  } else if (status === 'error') {
    cls = 'badge badge-loss';
    label = 'خطأ مزامنة';
    icon = <AlertTriangle size={12} />;
  } else if (pendingCount > 0) {
    cls = 'badge badge-primary';
    label = `محلي (${pendingCount})`;
  }

  return (
    <button
      id="sync-status-btn"
      type="button"
      className={cls}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        padding: '5px 10px',
        fontSize: '0.73rem',
        border: '1px solid transparent',
      }}
      title="حالة المزامنة السحابية والحساب"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
