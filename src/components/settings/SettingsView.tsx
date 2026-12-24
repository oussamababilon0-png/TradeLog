import { useRef, useState } from 'react';
import {
  Database,
  Download,
  Globe,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccountSettings,
  BackupPayload,
  MarketDefinition,
  StrategyDefinition,
  TradeRepositoryState,
} from '../../types/trade';
import {
  downloadJsonFile,
  exportFullBackup,
  parseAndValidateBackup,
} from '../../services/backup';
import { createId } from '../../utils/format';

interface SettingsViewProps {
  state: TradeRepositoryState;
  hasSampleData: boolean;
  onUpdateSettings: (patch: Partial<AccountSettings>) => void;
  onAddStrategy: (strategy: StrategyDefinition) => void;
  onDeleteStrategy: (id: string) => void;
  onAddMarket: (market: MarketDefinition) => void;
  onRestoreBackup: (payload: BackupPayload) => Promise<void>;
  onLoadSampleData: () => void;
  onClearAllTrades: () => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const STRATEGY_COLORS = ['#3b82f6', '#10b981', '#06b6d4', '#f59e0b', '#ec4899', '#84cc16'];

export function SettingsView({
  state,
  hasSampleData,
  onUpdateSettings,
  onAddStrategy,
  onDeleteStrategy,
  onAddMarket,
  onRestoreBackup,
  onLoadSampleData,
  onClearAllTrades,
  onNotify,
}: SettingsViewProps) {
  const { settings, strategies, markets } = state;
  const [newStrategyName, setNewStrategyName] = useState('');
  const [newStrategyDesc, setNewStrategyDesc] = useState('');
  const [newMarketSymbol, setNewMarketSymbol] = useState('');
  const [newMarketLabel, setNewMarketLabel] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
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
    const payload = await exportFullBackup(state, true);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(payload, `tradelog-backup-${stamp}.json`);
    onNotify('تم تصدير النسخة الاحتياطية (مع الصور والملاحظات)');
  };

  const handleImport = async (file: File) => {
    try {
      const payload = await parseAndValidateBackup(file);
      await onRestoreBackup(payload);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر قراءة الملف', 'error');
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

      {/* Backup & Data Controls */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <Database size={17} className="text-win" />
              البيانات والنسخ الاحتياطي (JSON)
            </h2>
            <p className="card-subtitle">
              تُحفظ الصفقات محلياً في المتصفح والصور في IndexedDB. يمكنك تصدير نسخة كاملة أو استعادتها في أي وقت.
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
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await handleImport(f);
              e.target.value = '';
            }}
          />

          <button type="button" className="btn btn-secondary btn-sm" onClick={onLoadSampleData}>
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
                تأكيد المسح النهائي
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
      </section>

      {/* Architecture Readiness Note (Requirement #10) */}
      <section className="card card-compact" style={{ background: 'rgba(16, 22, 31, 0.6)' }}>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          جاهزية التوسع المستقبلي (Core Architecture)
        </div>
        <p style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          تم فصل طبقة البيانات (<span className="mono">ITradeRepository</span>) ومحرك التحليلات (<span className="mono">analytics.ts</span>) وكتالوج الأسواق والاستراتيجيات عن واجهة المستخدم.
          هذا يسمح بإضافة الاستيراد الآلي (CSV/MT5/Tradovate)، والمزامنة السحابية (Supabase/PostgreSQL)، وتعدد الحسابات لاحقاً دون إعادة بناء التطبيق.
        </p>
      </section>
    </div>
  );
}
