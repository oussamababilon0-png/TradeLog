import { AlertOctagon, Download, RefreshCw } from 'lucide-react';
import type { StorageErrorInfo } from '../../hooks/useTradeStore';

interface StorageErrorBannerProps {
  error: StorageErrorInfo;
  onRetry: () => void;
}

export function StorageErrorBanner({ error, onRetry }: StorageErrorBannerProps) {
  const handleDownloadRaw = () => {
    if (!error.rawPreservedData) return;
    const blob = new Blob([error.rawPreservedData], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradelog-raw-recovery-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="alert"
      style={{
        padding: '14px 16px',
        borderRadius: 'var(--radius-md)',
        background: 'rgba(239, 68, 68, 0.12)',
        border: '1px solid rgba(239, 68, 68, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-loss-text)', fontWeight: 700 }}>
        <AlertOctagon size={18} />
        <span>تم إيقاف الحفظ التلقائي لحماية بياناتك</span>
      </div>
      <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
        {error.message}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} />
          إعادة محاولة التحميل
        </button>
        {error.rawPreservedData ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadRaw}>
            <Download size={14} />
            تنزيل البيانات الخام المحفوظة
          </button>
        ) : null}
      </div>
    </div>
  );
}
