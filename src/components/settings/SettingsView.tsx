import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Database,
  Download,
  Globe,
  History,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccountSettings,
  AuthUserSummary,
  BackupPayload,
  BackupValidationResult,
  MarketDefinition,
  SafetySnapshot,
  StrategyDefinition,
  SyncStatus,
  TradeRepositoryState,
} from '../../types/trade';
import type { SupabaseConfigStatus } from '../../services/supabaseClient';
import {
  downloadJsonFile,
  exportFullBackup,
  parseAndValidateBackupFile,
} from '../../services/backup';
import { createId } from '../../utils/format';

interface SettingsViewProps {
  state: TradeRepositoryState;
  hasSampleData: boolean;
  snapshots: SafetySnapshot[];
  supabaseConfig: SupabaseConfigStatus;
  user: AuthUserSummary | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  pendingOutboxCount: number;
  conflictCount: number;
  onUpdateSettings: (patch: Partial<AccountSettings>) => void;
  onAddStrategy: (strategy: StrategyDefinition) => void;
  onDeleteStrategy: (id: string) => void;
  onAddMarket: (market: MarketDefinition) => void;
  onRestoreBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => Promise<boolean>;
  onRestoreSnapshot: (snapshot: SafetySnapshot) => Promise<boolean>;
  onLoadSampleData: () => Promise<void> | void;
  onClearAllTrades: () => Promise<void>;
  onOpenAuthModal: () => void;
  onOpenConflictsModal: () => void;
  onSyncNow: () => void;
  onNotify: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const STRATEGY_COLORS = ['#3b82f6', '#10b981', '#06b6d4', '#f59e0b', '#ec4899', '#84cc16'];

export function SettingsView({
  state,
  hasSampleData,
  snapshots,
  supabaseConfig,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  pendingOutboxCount,
  conflictCount,
  onUpdateSettings,
  onAddStrategy,
  onDeleteStrategy,
  onAddMarket,
  onRestoreBackup,
  onRestoreSnapshot,
  onLoadSampleData,
  onClearAllTrades,
  onOpenAuthModal,
  onOpenConflictsModal,
  onSyncNow,
  onNotify,
}: SettingsViewProps) {
  const { settings, strategies, markets } = state;
  const [newStrategyName, setNewStrategyName] = useState('');
  const [newStrategyDesc, setNewStrategyDesc] = useState('');
  const [newMarketSymbol, setNewMarketSymbol] = useState('');
  const [newMarketLabel, setNewMarketLabel] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Validated import preview state (NEVER overwrites without explicit confirmation!)
  const [importReview, setImportReview] = useState<{
    filename: string;
    result: BackupValidationResult;
  } | null>(null);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [importing, setImporting] = useState(false);
  const [confirmSnapshotId, setConfirmSnapshotId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleAddStrategy = () => {
    const name = newStrategyName.trim();
    if (!name) return;
    onAddStrategy({
      id: createId('strat'),
      name,
      description: newStrategyDesc.trim() || undefined,
      color: STRATEGY_COLORS[strategies.length % STRATEGY_COLORS.length],
    });
    setNewStrategyName('');
    setNewStrategyDesc('');
  };

  const handleAddMarket = () => {
    const sym = newMarketSymbol.trim().toUpperCase();
    if (!sym) return;
    if (markets.some((m) => m.id.toUpperCase() === sym)) {
      onNotify('هذا السوق موجود بالفعل', 'info');
      return;
    }
    onAddMarket({
      id: sym,
      symbol: sym,
      shortLabel: sym,
      label: newMarketLabel.trim() || sym,
      category: 'other',
      categoryLabel: 'سوق مخصص',
      isDefault: false,
    });
    setNewMarketSymbol('');
    setNewMarketLabel('');
  };

  const handleExport = async () => {
    try {
      const payload = await exportFullBackup(state, true);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJsonFile(payload, `tradelog-backup-${stamp}.json`);
      onNotify(
        `تم تصدير النسخة الاحتياطية بنجاح (${payload.trades.length} صفقة، ${
          payload.attachments?.length ?? 0
        } صورة)`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? `فشل تصدير النسخة الاحتياطية: ${err.message}` : 'فشل تصدير النسخة الاحتياطية.',
        'error'
      );
    }
  };

  const handleSelectImportFile = async (file: File) => {
    try {
      const result = await parseAndValidateBackupFile(file);
      setImportReview({ filename: file.name, result });
      setImportMode('replace');
      if (!result.valid) {
        onNotify('ملف النسخة الاحتياطية غير صالح — لم يتم تعديل بياناتك', 'error');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر قراءة الملف', 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!importReview?.result.valid || !importReview.result.payload) return;
    setImporting(true);
    try {
      const ok = await onRestoreBackup(importReview.result.payload, importMode);
      if (ok) setImportReview(null);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="animate-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Account Settings */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">إعدادات الحساب والعرض</h2>
            <p className="card-subtitle">تؤثر على حسابات منحنى نمو الحساب وأقصى تراجع (Drawdown)</p>
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label className="field-label">اسم الحساب</label>
            <input
              type="text"
              className="input"
              value={settings.accountName}
              onChange={(e) => onUpdateSettings({ accountName: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="field-label">رأس المال الابتدائي</label>
            <input
              type="number"
              className="input mono"
              value={settings.startingBalance}
              onChange={(e) =>
                onUpdateSettings({ startingBalance: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div className="field">
            <label className="field-label">العملة</label>
            <select
              className="select"
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value as 'USD' | 'EUR' })}
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label className="field-label">السوق الافتراضي</label>
            <select
              className="select"
              value={settings.defaultMarketId}
              onChange={(e) => onUpdateSettings({ defaultMarketId: e.target.value })}
            >
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">وحدة العرض الافتراضية</label>
            <select
              className="select"
              value={settings.displayMetric}
              onChange={(e) => onUpdateSettings({ displayMetric: e.target.value as 'pnl' | 'r' })}
            >
              <option value="pnl">القيمة النقدية ($ / €)</option>
              <option value="r">مضاعف المخاطرة (R-Multiple)</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">عرض عطلة نهاية الأسبوع في التقويم</label>
            <select
              className="select"
              value={settings.showWeekendsInCalendar ? 'yes' : 'no'}
              onChange={(e) =>
                onUpdateSettings({ showWeekendsInCalendar: e.target.value === 'yes' })
              }
            >
              <option value="yes">إظهار جميع أيام الأسبوع</option>
              <option value="no">أيام التداول فقط (الإثنين – الجمعة)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Cloud Sync & Supabase Account Card */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <Cloud size={17} className="text-info" />
              المزامنة السحابية بين الأجهزة (Supabase)
            </h2>
            <p className="card-subtitle">
              {user
                ? `متصل بالحساب: ${user.email}`
                : supabaseConfig.configured
                  ? 'سجّل الدخول لمزامنة الصفقات والملاحظات والصور بين هاتفك وحاسوبك'
                  : 'يعمل التطبيق محلياً بأمان عبر IndexedDB إلى حين ربط متغيرات بيئة Supabase'}
            </p>
          </div>
          <span
            className={`badge ${
              conflictCount > 0 || syncStatus === 'error'
                ? 'badge-loss'
                : syncStatus === 'synced'
                  ? 'badge-win'
                  : syncStatus === 'offline'
                    ? 'badge-warn'
                    : syncStatus === 'syncing'
                      ? 'badge-info'
                      : ''
            }`}
          >
            {conflictCount > 0
              ? `${conflictCount} تعارض`
              : syncStatus === 'synced'
                ? 'متزامن'
                : syncStatus === 'syncing'
                  ? 'جارٍ المزامنة'
                  : syncStatus === 'offline'
                    ? 'غير متصل'
                    : syncStatus === 'error'
                      ? 'خطأ مزامنة'
                      : 'محلي فقط'}
          </span>
        </div>

        {syncError ? (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-loss-soft)',
              color: 'var(--accent-loss-text)',
              fontSize: '0.8rem',
            }}
          >
            {syncError}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuthModal}>
            <ShieldCheck size={14} />
            {user ? 'إدارة الحساب السحابي' : 'تسجيل الدخول / إنشاء حساب'}
          </button>

          {user ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={syncStatus === 'syncing'}
              onClick={onSyncNow}
            >
              <RefreshCw size={14} className={syncStatus === 'syncing' ? 'spin' : ''} />
              مزامنة الآن
            </button>
          ) : null}

          {conflictCount > 0 ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={onOpenConflictsModal}>
              <AlertTriangle size={14} />
              مراجعة وحل التعارضات ({conflictCount})
            </button>
          ) : null}

          {pendingOutboxCount > 0 ? (
            <span className="badge badge-warn mono">{pendingOutboxCount} تغيير بانتظار المزامنة</span>
          ) : null}

          {lastSyncedAt ? (
            <span className="mono text-muted" style={{ fontSize: '0.73rem' }}>
              آخر مزامنة: {new Date(lastSyncedAt).toLocaleString('ar-EG')}
            </span>
          ) : null}
        </div>
      </section>

      <div className="grid-2">
        {/* Strategies Manager */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Layers size={17} className="text-primary-accent" />
              الاستراتيجيات ({strategies.length})
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {strategies.map((s) => (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      background: s.color,
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{s.name}</div>
                    {s.description ? (
                      <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                        {s.description}
                      </div>
                    ) : null}
                  </div>
                </div>
                {strategies.length > 1 ? (
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: 28, height: 28 }}
                    onClick={() => onDeleteStrategy(s.id)}
                    aria-label={`حذف ${s.name}`}
                  >
                    <Trash2 size={13} className="text-loss" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <div className="form-grid-2" style={{ marginTop: 4 }}>
            <input
              type="text"
              className="input"
              placeholder="اسم استراتيجية جديدة..."
              value={newStrategyName}
              onChange={(e) => setNewStrategyName(e.target.value)}
            />
            <input
              type="text"
              className="input"
              placeholder="وصف مختصر (اختياري)"
              value={newStrategyDesc}
              onChange={(e) => setNewStrategyDesc(e.target.value)}
            />
          </div>
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddStrategy}>
              <Plus size={14} />
              إضافة استراتيجية
            </button>
          </div>
        </section>

        {/* Extensible Markets Catalog */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Globe size={17} className="text-info" />
              الأسواق المعتمدة ({markets.length})
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {markets.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <strong className="mono" style={{ fontSize: '0.88rem' }}>
                    {m.shortLabel}
                  </strong>
                  <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                    {m.label}
                  </div>
                </div>
                <span className="badge">{m.categoryLabel}</span>
              </div>
            ))}
          </div>

          <div className="form-grid-2" style={{ marginTop: 4 }}>
            <input
              type="text"
              className="input mono"
              placeholder="الرمز (مثال: ES / USDJPY)"
              value={newMarketSymbol}
              onChange={(e) => setNewMarketSymbol(e.target.value)}
            />
            <input
              type="text"
              className="input"
              placeholder="الوصف (اختياري)"
              value={newMarketLabel}
              onChange={(e) => setNewMarketLabel(e.target.value)}
            />
          </div>
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddMarket}>
              <Plus size={14} />
              إضافة سوق جديد
            </button>
          </div>
        </section>
      </div>

      {/* Safe Backup & Restore Controls */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <Database size={17} className="text-win" />
              البيانات والنسخ الاحتياطي الآمن (JSON)
            </h2>
            <p className="card-subtitle">
              تُحفظ الصفقات والصور محلياً في IndexedDB. يتم التحقق من صحة أي ملف ومعاينته وإنشاء نسخة أمان تلقائية قبل أي استبدال.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExport}>
            <Download size={14} />
            تصدير نسخة احتياطية كاملة
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={14} />
            استيراد نسخة احتياطية
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await handleSelectImportFile(f);
              e.target.value = '';
            }}
          />

          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onLoadSampleData()}>
            <RotateCcw size={14} />
            تحميل البيانات التجريبية
          </button>

          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={14} />
              {hasSampleData ? 'مسح البيانات التجريبية والبدء من الصفر' : 'مسح جميع الصفقات'}
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  await onClearAllTrades();
                  setConfirmClear(false);
                }}
              >
                تأكيد المسح (مع حفظ نسخة أمان)
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmClear(false)}
              >
                إلغاء
              </button>
            </div>
          )}
        </div>

        {/* Import Validation & Preview Panel */}
        {importReview ? (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: importReview.result.valid
                ? 'rgba(59, 130, 246, 0.08)'
                : 'rgba(239, 68, 68, 0.09)',
              border: importReview.result.valid
                ? '1px solid rgba(59, 130, 246, 0.28)'
                : '1px solid rgba(239, 68, 68, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: '0.88rem' }}>
                {importReview.result.valid
                  ? `معاينة النسخة قبل الاستيراد: ${importReview.filename}`
                  : `ملف غير صالح: ${importReview.filename}`}
              </strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setImportReview(null)}
              >
                إلغاء
              </button>
            </div>

            {!importReview.result.valid ? (
              <ul style={{ paddingRight: 18, fontSize: '0.8rem', color: 'var(--accent-loss-text)', lineHeight: 1.65 }}>
                {importReview.result.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            ) : importReview.result.summary ? (
              <>
                <div className="form-grid-3" style={{ fontSize: '0.8rem' }}>
                  <div style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)' }}>
                    الصفقات: <strong className="mono">{importReview.result.summary.tradesCount}</strong>{' '}
                    <span className="text-muted">
                      ({importReview.result.summary.liveCount} حقيقي / {importReview.result.summary.backtestCount} باك تست)
                    </span>
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)' }}>
                    الاستراتيجيات: <strong className="mono">{importReview.result.summary.strategiesCount}</strong> • الأسواق:{' '}
                    <strong className="mono">{importReview.result.summary.marketsCount}</strong>
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)' }}>
                    الملاحظات: <strong className="mono">{importReview.result.summary.dailyNotesCount}</strong> • الصور:{' '}
                    <strong className="mono">{importReview.result.summary.attachmentsCount}</strong>
                  </div>
                </div>

                {importReview.result.warnings.length > 0 ? (
                  <ul style={{ paddingRight: 18, fontSize: '0.78rem', color: 'var(--accent-warn-text)', lineHeight: 1.55 }}>
                    {importReview.result.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                ) : null}

                <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                  <button
                    type="button"
                    className={`seg-btn ${importMode === 'replace' ? 'active-blue' : ''}`}
                    onClick={() => setImportMode('replace')}
                  >
                    استبدال الكل (مع نسخة أمان تلقائية)
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${importMode === 'merge' ? 'active-blue' : ''}`}
                    onClick={() => setImportMode('merge')}
                  >
                    دمج مع البيانات الحالية
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={importing}
                    onClick={() => void handleConfirmImport()}
                  >
                    {importing
                      ? 'جارٍ الاستيراد...'
                      : importMode === 'replace'
                        ? 'تأكيد الاستبدال والاستيراد'
                        : 'تأكيد الدمج والاستيراد'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setImportReview(null)}
                  >
                    إلغاء وعدم التعديل
                  </button>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {/* Automatic Safety Snapshots List */}
        {snapshots.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
            <div className="section-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <History size={14} />
                نقاط الاستعادة التلقائية ({snapshots.length})
              </span>
            </div>
            {snapshots.slice(0, 5).map((snap) => (
              <div
                key={snap.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.78rem',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{snap.label}</div>
                  <div className="mono text-muted" style={{ fontSize: '0.71rem' }}>
                    {new Date(snap.createdAt).toLocaleString('ar-EG')} • {snap.summary.tradesCount} صفقة •{' '}
                    {snap.summary.attachmentsCount} صورة
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      downloadJsonFile(snap.payload, `tradelog-snapshot-${snap.createdAt.slice(0, 10)}.json`)
                    }
                  >
                    <Download size={13} />
                    تنزيل
                  </button>
                  {confirmSnapshotId === snap.id ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await onRestoreSnapshot(snap);
                        setConfirmSnapshotId(null);
                      }}
                    >
                      تأكيد الاستعادة
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmSnapshotId(snap.id)}
                    >
                      استعادة
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Architecture Readiness Note */}
      <section className="card card-compact" style={{ background: 'rgba(16, 22, 31, 0.6)' }}>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          الأمان وبنية التخزين والمزامنة
        </div>
        <p style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          جميع البيانات تُخزَّن محلياً في <span className="mono">IndexedDB v2</span> مع معاملات ذرية وقفل حفظ تلقائي عند أي خطأ قراءة. وعند تفعيل <span className="mono">Supabase</span> تُحمى الجداول والصور بسياسات <span className="mono">Row Level Security (RLS)</span> مع كشف تعارضات ثلاثي الاتجاه ودعم العمل بدون إنترنت.
        </p>
      </section>
    </div>
  );
}
