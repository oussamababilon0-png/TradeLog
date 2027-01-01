import { AlertTriangle, Cloud, Copy, Laptop, X } from 'lucide-react';
import type {
  ConflictResolutionChoice,
  DailyJournalEntry,
  SettingsSyncEnvelope,
  SyncConflict,
  Trade,
} from '../../types/trade';

interface ConflictResolutionModalProps {
  conflicts: SyncConflict[];
  onResolve: (conflictId: string, choice: ConflictResolutionChoice) => Promise<void>;
  onClose: () => void;
}

function renderVersionSummary(conflict: SyncConflict, side: 'local' | 'remote') {
  const data = side === 'local' ? conflict.localVersion : conflict.remoteVersion;
  if (conflict.entityType === 'trade') {
    const t = data as Trade;
    if (t.deletedAt) {
      return <div className="text-loss" style={{ fontSize: '0.82rem', fontWeight: 600 }}>تم حذف هذه الصفقة</div>;
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.8rem' }}>
        <div>
          السوق / الاتجاه: <strong className="mono">{t.marketId}</strong> ({t.direction === 'long' ? 'شراء' : 'بيع'})
        </div>
        <div>
          النتيجة: <strong className="mono">{t.outcome}</strong> •{' '}
          <span className="mono">{t.pnl ?? '—'} $</span> •{' '}
          <span className="mono">{t.rMultiple ?? '—'} R</span>
        </div>
        {t.summary ? <div className="text-secondary">{t.summary}</div> : null}
        {t.ict?.lessonLearned ? (
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            الدرس: {t.ict.lessonLearned}
          </div>
        ) : null}
      </div>
    );
  }
  if (conflict.entityType === 'daily_note') {
    const n = data as DailyJournalEntry;
    return (
      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        <div>{n.note || '—'}</div>
        {n.biasNote ? <div className="text-muted" style={{ marginTop: 4 }}>Bias: {n.biasNote}</div> : null}
      </div>
    );
  }
  const env = data as SettingsSyncEnvelope;
  return (
    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
      <div>الحساب: {env.settings.accountName}</div>
      <div>رأس المال: <span className="mono">{env.settings.startingBalance} {env.settings.currency}</span></div>
      <div>الاستراتيجيات: <span className="mono">{env.strategies.length}</span> • الأسواق: <span className="mono">{env.markets.length}</span></div>
    </div>
  );
}

export function ConflictResolutionModal({
  conflicts,
  onResolve,
  onClose,
}: ConflictResolutionModalProps) {
  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} className="text-warn" />
            <div>
              <h2 className="modal-title">حل تعارضات المزامنة ({conflicts.length})</h2>
              <p className="card-subtitle">
                لم يتم استبدال أي بيانات تلقائياً — اختر النسخة التي تريد الاحتفاظ بها
              </p>
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {conflicts.length === 0 ? (
            <div className="text-secondary" style={{ textAlign: 'center', padding: 18 }}>
              لا توجد تعارضات حالياً — جميع البيانات متزامنة.
            </div>
          ) : (
            conflicts.map((conflict) => (
              <div
                key={conflict.id}
                style={{
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                  borderRadius: 'var(--radius-md)',
                  padding: 14,
                  background: 'rgba(245, 158, 11, 0.05)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{conflict.label}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                    {conflict.reason}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700 }}>
                      <Laptop size={14} className="text-primary-accent" />
                      <span>النسخة المحلية</span>
                    </div>
                    {renderVersionSummary(conflict, 'local')}
                    <div className="mono text-muted" style={{ fontSize: '0.68rem' }}>
                      {new Date(conflict.localUpdatedAt).toLocaleString('ar-EG')}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700 }}>
                      <Cloud size={14} className="text-info" />
                      <span>النسخة السحابية</span>
                    </div>
                    {renderVersionSummary(conflict, 'remote')}
                    <div className="mono text-muted" style={{ fontSize: '0.68rem' }}>
                      {new Date(conflict.remoteUpdatedAt).toLocaleString('ar-EG')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onResolve(conflict.id, 'keep_local')}
                  >
                    <Laptop size={13} />
                    الاحتفاظ بالمحلي
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onResolve(conflict.id, 'keep_remote')}
                  >
                    <Cloud size={13} />
                    استخدام السحابي
                  </button>
                  {conflict.entityType === 'trade' ? (
                    <button
                      type="button"
                      className="btn btn-win btn-sm"
                      onClick={() => onResolve(conflict.id, 'keep_both')}
                    >
                      <Copy size={13} />
                      الاحتفاظ بالنسختين
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
