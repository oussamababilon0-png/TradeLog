import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import type {
  MarketDefinition,
  SessionId,
  SetupGrade,
  StrategyDefinition,
  Trade,
  TradeDirection,
  TradeMode,
  TradeOutcome,
} from '../../types/trade';
import {
  DEFAULT_ICT_CHECKLIST,
  ICT_KILLZONES,
  MISTAKE_OPTIONS,
  TIMEFRAME_OPTIONS,
  TRADING_SESSIONS,
} from '../../data/constants';
import { computePlannedRR, createId } from '../../utils/format';

interface TradeFormModalProps {
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  defaultMarketId: string;
  defaultMode: TradeMode;
  defaultDate?: string;
  onClose: () => void;
  onSave: (trade: Trade, openReviewAfter?: boolean) => void;
}

export function TradeFormModal({
  markets,
  strategies,
  defaultMarketId,
  defaultMode,
  defaultDate,
  onClose,
  onSave,
}: TradeFormModalProps) {
  // Minimal quick fields (never forcing prices or SL!)
  const [date, setDate] = useState(defaultDate || '2026-12-23');
  const [time, setTime] = useState('');
  const [mode, setMode] = useState<TradeMode>(defaultMode);
  const [marketId, setMarketId] = useState(defaultMarketId || markets[0]?.id || 'US100');
  const [direction, setDirection] = useState<TradeDirection>('long');
  const [outcome, setOutcome] = useState<TradeOutcome>('win');
  const [pnlInput, setPnlInput] = useState('');
  const [rInput, setRInput] = useState('');
  const [session, setSession] = useState<SessionId>('ny_am');
  const [strategyId, setStrategyId] = useState(strategies[0]?.id || '');
  const [summary, setSummary] = useState('');
  const [setupGrade, setSetupGrade] = useState<SetupGrade | ''>('A');
  const [killzone, setKillzone] = useState<string>(ICT_KILLZONES[2]);
  const [mistakes, setMistakes] = useState<string[]>([]);

  // Optional execution section — collapsed by default so logging stays effortless!
  const [showExecution, setShowExecution] = useState(false);
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [positionSize, setPositionSize] = useState('');
  const [commission, setCommission] = useState('');
  const [timeframe, setTimeframe] = useState('5m');

  const toNum = (v: string): number | null => {
    if (!v.trim()) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const plannedRR = computePlannedRR(toNum(entryPrice), toNum(stopLoss), toNum(takeProfit));

  const toggleMistake = (id: string) => {
    setMistakes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (openReviewAfter = false) => {
    let parsedPnl = toNum(pnlInput);
    let parsedR = toNum(rInput);

    // Friendly sign normalization based on outcome if user entered positive number for a loss
    if (outcome === 'loss') {
      if (parsedPnl !== null && parsedPnl > 0) parsedPnl = -parsedPnl;
      if (parsedR !== null && parsedR > 0) parsedR = -parsedR;
    } else if (outcome === 'breakeven') {
      if (parsedPnl === null) parsedPnl = 0;
      if (parsedR === null) parsedR = 0;
    }

    const now = new Date().toISOString();
    const trade: Trade = {
      id: createId('tr'),
      date,
      time: time || undefined,
      mode,
      marketId,
      direction,
      outcome,
      pnl: outcome === 'pending' ? parsedPnl : parsedPnl ?? 0,
      rMultiple: parsedR,
      session,
      strategyId,
      reviewStatus: 'pending',
      mistakes,
      tags: [],
      summary: summary.trim() || undefined,
      execution:
        entryPrice || exitPrice || stopLoss || takeProfit || positionSize || commission
          ? {
              entryPrice: toNum(entryPrice),
              exitPrice: toNum(exitPrice),
              stopLoss: toNum(stopLoss),
              takeProfit: toNum(takeProfit),
              positionSize: toNum(positionSize),
              commission: toNum(commission),
              timeframe,
            }
          : undefined,
      ict: {
        killzone,
        setupGrade: setupGrade || undefined,
        liquiditySweep: [],
        pdArrays: [],
        confirmations: [],
        checklist: DEFAULT_ICT_CHECKLIST.map((item) => ({ ...item, checked: false })),
      },
      attachmentIds: [],
      createdAt: now,
      updatedAt: now,
    };

    onSave(trade, openReviewAfter);
  };

  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">تسجيل صفقة سريعة</h2>
            <p className="card-subtitle">
              أدخل الأساسيات فقط — تفاصيل الدخول والخروج ووقف الخسارة اختيارية بالكامل
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Mode + Direction */}
          <div className="form-grid-2">
            <div className="field">
              <span className="field-label">نوع الصفقة</span>
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'live' ? 'active-blue' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setMode('live')}
                >
                  تداول حقيقي
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'backtest' ? 'active-blue' : ''}`}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setMode('backtest')}
                >
                  باك تست
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">الاتجاه</span>
              <div className="segmented" style={{ width: '100%' }}>
                <button
                  type="button"
                  className={`seg-btn ${direction === 'long' ? 'active' : ''}`}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    color: direction === 'long' ? 'var(--accent-win-text)' : undefined,
                  }}
                  onClick={() => setDirection('long')}
                >
                  شراء (Long)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${direction === 'short' ? 'active' : ''}`}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    color: direction === 'short' ? 'var(--accent-loss-text)' : undefined,
                  }}
                  onClick={() => setDirection('short')}
                >
                  بيع (Short)
                </button>
              </div>
            </div>
          </div>

          {/* Market, Date, Outcome */}
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="new-trade-market">
                السوق
              </label>
              <select
                id="new-trade-market"
                className="select"
                value={marketId}
                onChange={(e) => setMarketId(e.target.value)}
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-date">
                التاريخ
              </label>
              <input
                id="new-trade-date"
                type="date"
                className="input mono"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-outcome">
                النتيجة
              </label>
              <select
                id="new-trade-outcome"
                className="select"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as TradeOutcome)}
              >
                <option value="win">رابحة (Win)</option>
                <option value="loss">خاسرة (Loss)</option>
                <option value="breakeven">تعادل (BE)</option>
                <option value="pending">قيد الدراسة / لقطة شارت</option>
              </select>
            </div>
          </div>

          {/* Flexible P&L / R (optional) */}
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="new-trade-pnl">
                الربح / الخسارة ($)
                <span className="field-hint">اختياري</span>
              </label>
              <input
                id="new-trade-pnl"
                type="number"
                step="any"
                className="input mono"
                placeholder={outcome === 'loss' ? 'مثال: -250' : 'مثال: 500'}
                value={pnlInput}
                onChange={(e) => setPnlInput(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-r">
                مضاعف المخاطرة (R)
                <span className="field-hint">اختياري</span>
              </label>
              <input
                id="new-trade-r"
                type="number"
                step="any"
                className="input mono"
                placeholder={outcome === 'loss' ? 'مثال: -1' : 'مثال: 2.5'}
                value={rInput}
                onChange={(e) => setRInput(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-grade">
                تقييم النموذج
                <span className="field-hint">اختياري</span>
              </label>
              <select
                id="new-trade-grade"
                className="select"
                value={setupGrade}
                onChange={(e) => setSetupGrade(e.target.value as SetupGrade | '')}
              >
                <option value="A+">A+ (مثالي)</option>
                <option value="A">A (ممتاز)</option>
                <option value="B">B (مقبول)</option>
                <option value="C">C (ضعيف)</option>
                <option value="">غير محدد</option>
              </select>
            </div>
          </div>

          {/* Session, Strategy, Killzone */}
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="new-trade-session">
                الجلسة
              </label>
              <select
                id="new-trade-session"
                className="select"
                value={session}
                onChange={(e) => setSession(e.target.value as SessionId)}
              >
                {TRADING_SESSIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.enName})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-strategy">
                الاستراتيجية
              </label>
              <select
                id="new-trade-strategy"
                className="select"
                value={strategyId}
                onChange={(e) => setStrategyId(e.target.value)}
              >
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-trade-kz">
                Killzone
                <span className="field-hint">اختياري</span>
              </label>
              <select
                id="new-trade-kz"
                className="select"
                value={killzone}
                onChange={(e) => setKillzone(e.target.value)}
              >
                {ICT_KILLZONES.map((kz) => (
                  <option key={kz} value={kz}>
                    {kz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary note */}
          <div className="field">
            <label className="field-label" htmlFor="new-trade-summary">
              ملخص سريع للفكرة / السبب
              <span className="field-hint">اختياري</span>
            </label>
            <input
              id="new-trade-summary"
              type="text"
              className="input"
              placeholder="مثال: سحب SSL في افتتاح نيويورك ثم MSS ودخول من FVG 1m..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>

          {/* Quick mistakes selector */}
          <div className="field">
            <span className="field-label">
              هل ارتكبت أي خطأ؟
              <span className="field-hint">اختياري</span>
            </span>
            <div className="chip-group">
              {MISTAKE_OPTIONS.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${mistakes.includes(m.id) ? 'selected-loss' : ''}`}
                  onClick={() => toggleMistake(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Optional Execution Details (Requirement #9) */}
          <div className="collapsible">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setShowExecution((v) => !v)}
            >
              <span>تفاصيل التنفيذ الاختيارية (الدخول، الخروج، وقف الخسارة، حجم العقد)</span>
              {showExecution ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showExecution ? (
              <div className="collapsible-content">
                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label">سعر الدخول</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="—"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">وقف الخسارة (SL)</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="—"
                      value={stopLoss}
                      onChange={(e) => setStopLoss(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">جني الأرباح (TP)</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="—"
                      value={takeProfit}
                      onChange={(e) => setTakeProfit(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label">سعر الخروج</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="—"
                      value={exitPrice}
                      onChange={(e) => setExitPrice(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">حجم العقد / العقود</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="—"
                      value={positionSize}
                      onChange={(e) => setPositionSize(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">الإطار الزمني / الوقت</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="select"
                        value={timeframe}
                        onChange={(e) => setTimeframe(e.target.value)}
                        style={{ flex: 1 }}
                      >
                        {TIMEFRAME_OPTIONS.map((tf) => (
                          <option key={tf} value={tf}>
                            {tf}
                          </option>
                        ))}
                      </select>
                      <input
                        type="time"
                        className="input mono"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        style={{ flex: 1 }}
                      />
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                  <div className="field" style={{ maxWidth: 180 }}>
                    <label className="field-label">العمولة ($)</label>
                    <input
                      type="number"
                      step="any"
                      className="input mono"
                      placeholder="0"
                      value={commission}
                      onChange={(e) => setCommission(e.target.value)}
                    />
                  </div>
                  {plannedRR !== null ? (
                    <span className="badge badge-info mono">
                      R:R المخطط = 1 : {plannedRR}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            إلغاء
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="save-and-review-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => handleSubmit(true)}
            >
              حفظ وفتح مراجعة ICT/SMC
            </button>
            <button
              id="save-quick-trade-btn"
              type="button"
              className="btn btn-primary"
              onClick={() => handleSubmit(false)}
            >
              <Plus size={15} />
              حفظ الصفقة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
