import { useState } from 'react';
import { Cloud, LogIn, LogOut, RefreshCw, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { AuthUserSummary, SyncStatus } from '../../types/trade';
import type { SupabaseConfigStatus } from '../../services/supabaseClient';

interface AuthModalProps {
  configStatus: SupabaseConfigStatus;
  user: AuthUserSummary | null;
  authLoading: boolean;
  authError: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  pendingOutboxCount: number;
  onClearError: () => void;
  onSignIn: (email: string, password: string) => Promise<boolean>;
  onSignUp: (email: string, password: string) => Promise<{ ok: boolean; needsEmailConfirm?: boolean }>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => void;
  onClose: () => void;
}

export function AuthModal({
  configStatus,
  user,
  authLoading,
  authError,
  syncStatus,
  syncError,
  lastSyncedAt,
  pendingOutboxCount,
  onClearError,
  onSignIn,
  onSignUp,
  onSignOut,
  onSyncNow,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmationMsg(null);
    onClearError();
    if (!email.trim() || password.length < 6) return;

    if (mode === 'signin') {
      const ok = await onSignIn(email.trim(), password);
      if (ok) onClose();
    } else {
      const res = await onSignUp(email.trim(), password);
      if (res.ok && res.needsEmailConfirm) {
        setConfirmationMsg('تم إنشاء حسابك. يرجى فتح بريدك الإلكتروني لتأكيد التسجيل ثم تسجيل الدخول.');
      } else if (res.ok) {
        onClose();
      }
    }
  };

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} className="text-primary-accent" />
            <h2 className="modal-title">الحساب والمزامنة السحابية</h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!configStatus.configured ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-warn-soft)',
                  border: '1px solid rgba(245, 158, 11, 0.25)',
                  color: 'var(--accent-warn-text)',
                  fontSize: '0.83rem',
                  lineHeight: 1.6,
                }}
              >
                {configStatus.error
                  ? configStatus.error
                  : 'المزامنة السحابية (Supabase) غير مربوطة بعد في هذه النسخة. التطبيق يعمل الآن بأمان كامل على التخزين المحلي IndexedDB.'}
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                لتفعيل المزامنة بين الأجهزة، أضف متغيري البيئة العامّين التاليين فقط (بدون أي مفاتيح سرية):
              </p>
              <div
                className="mono"
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                }}
              >
                VITE_SUPABASE_URL=...
                <br />
                VITE_SUPABASE_ANON_KEY=...
              </div>
            </div>
          ) : user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>مسجّل الدخول بـ</span>
                  <span className="badge badge-win">
                    <ShieldCheck size={11} />
                    RLS محمي
                  </span>
                </div>
                <strong className="mono" style={{ fontSize: '0.9rem' }}>
                  {user.email}
                </strong>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  الحالة:{' '}
                  <strong>
                    {syncStatus === 'synced'
                      ? 'متزامن'
                      : syncStatus === 'syncing'
                        ? 'جارٍ المزامنة...'
                        : syncStatus === 'offline'
                          ? 'غير متصل (تُحفظ محلياً)'
                          : 'خطأ في المزامنة'}
                  </strong>
                  {pendingOutboxCount > 0 ? ` • تغييرات بالانتظار: ${pendingOutboxCount}` : ''}
                </div>
                {lastSyncedAt ? (
                  <div className="mono text-muted" style={{ fontSize: '0.7rem' }}>
                    آخر مزامنة: {new Date(lastSyncedAt).toLocaleString('ar-EG')}
                  </div>
                ) : null}
              </div>

              {syncError ? (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--accent-loss-soft)',
                    color: 'var(--accent-loss-text)',
                    fontSize: '0.8rem',
                  }}
                >
                  {syncError}
                </div>
              ) : null}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={syncStatus === 'syncing'}
                  onClick={onSyncNow}
                >
                  <RefreshCw size={14} className={syncStatus === 'syncing' ? 'spin' : ''} />
                  مزامنة الآن
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={authLoading}
                  onClick={onSignOut}
                >
                  <LogOut size={14} />
                  تسجيل الخروج
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'signin' ? 'active-blue' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setMode('signin');
                    onClearError();
                  }}
                >
                  <LogIn size={13} />
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'signup' ? 'active-blue' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    setMode('signup');
                    onClearError();
                  }}
                >
                  <UserPlus size={13} />
                  إنشاء حساب
                </button>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="auth-email">
                  البريد الإلكتروني
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  className="input mono"
                  placeholder="trader@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="auth-password">
                  كلمة المرور
                  <span className="field-hint">6 أحرف على الأقل</span>
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  className="input mono"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {authError ? (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--accent-loss-soft)',
                    color: 'var(--accent-loss-text)',
                    fontSize: '0.8rem',
                  }}
                >
                  {authError}
                </div>
              ) : null}

              {confirmationMsg ? (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--accent-win-soft)',
                    color: 'var(--accent-win-text)',
                    fontSize: '0.8rem',
                  }}
                >
                  {confirmationMsg}
                </div>
              ) : null}

              <button
                type="submit"
                className="btn btn-primary"
                disabled={authLoading}
                style={{ width: '100%' }}
              >
                {authLoading
                  ? 'جارٍ المعالجة...'
                  : mode === 'signin'
                    ? 'تسجيل الدخول والمزامنة'
                    : 'إنشاء حساب جديد'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
