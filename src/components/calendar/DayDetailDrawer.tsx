import { useEffect, useState } from 'react';
import { BookOpenCheck, Plus, Save, X } from 'lucide-react';
import type {
  DailyJournalEntry,
  MarketDefinition,
  StrategyDefinition,
  Trade,
} from '../../types/trade';
import type { DailyAggregate } from '../../services/analytics';
import { TRADING_SESSIONS } from '../../data/constants';
import { formatArabicDate, formatCurrency, formatR } from '../../utils/format';
import {
  DirectionBadge,
  GradeBadge,
  ModeBadge,
  OutcomeBadge,
  ReviewStatusBadge,
} from '../common/Badges';

interface DayDetailDrawerProps {
  dateStr: string;
  aggregate?: DailyAggregate;
  journalEntry?: DailyJournalEntry;
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  currency: 'USD' | 'EUR';
  onClose: () => void;
  onSelectTrade: (trade: Trade) => void;
  onAddTradeForDate: (dateStr: string) => void;
  onSaveDailyNote: (entry: DailyJournalEntry) => void;
}

export function DayDetailDrawer({
  dateStr,
  aggregate,
  journalEntry,
  markets,
  strategies,
  currency,
  onClose,
  onSelectTrade,
  onAddTradeForDate,
  onSaveDailyNote,
}: DayDetailDrawerProps) {
  const [note, setNote] = useState(journalEntry?.note ?? '');
  const [biasNote, setBiasNote] = useState(journalEntry?.biasNote ?? '');

  useEffect(() => {
    setNote(journalEntry?.note ?? '');
    setBiasNote(journalEntry?.biasNote ?? '');
  }, [dateStr, journalEntry]);

  const marketMap = new Map(markets.map((m) => [m.id, m.shortLabel]));
  const strategyMap = new Map(strategies.map((s) => [s.id, s.name]));
  const sessionMap = new Map(TRADING_SESSIONS.map((s) => [s.id, s.name]));

  const handleSaveNote = () => {
    onSaveDailyNote({
      date: dateStr,
      note: note.trim(),
      biasNote: biasNote.trim(),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="drawer-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>تفاصيل يوم التداول</div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 2 }}>
              {formatArabicDate(dateStr)}
            </h2>
            <div className="mono text-muted" style={{ fontSize: '0.74rem', marginTop: 2 }}>
              {dateStr}
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="إغلاق">
            <X size={19} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Daily Summary Strip */}
          <div className="form-grid-3">
            <div className="kpi-card" style={{ padding: '11px 13px' }}>
              <span className="kpi-label">صافي اليوم</span>
              <span
                className={`kpi-value ${
                  !aggregate
                    ? ''
                    : aggregate.netPnl > 0
                      ? 'text-win'
                      : aggregate.netPnl < 0
                        ? 'text-loss'
                        : ''
                }`}
                style={{ fontSize: '1.08rem' }}
              >
                {aggregate
                  ? formatCurrency(aggregate.netPnl, currency, { signed: true })
                  : formatCurrency(0, currency)}
              </span>
            </div>
            <div className="kpi-card" style={{ padding: '11px 13px' }}>
              <span className="kpi-label">إجمالي R</span>
              <span
                className={`kpi-value ${
                  !aggregate
                    ? ''
                    : aggregate.netR > 0
                      ? 'text-win'
                      : aggregate.netR < 0
                        ? 'text-loss'
                        : ''
                }`}
                style={{ fontSize: '1.08rem' }}
              >
                {aggregate ? formatR(aggregate.netR) : '0.0R'}
              </span>
            </div>
            <div className="kpi-card" style={{ padding: '11px 13px' }}>
              <span className="kpi-label">الصفقات</span>
              <span className="kpi-value" style={{ fontSize: '1.08rem' }}>
                {aggregate ? aggregate.tradeCount : 0}
              </span>
              {aggregate ? (
                <span className="kpi-sub mono" style={{ fontSize: '0.68rem' }}>
                  {aggregate.wins}W / {aggregate.losses}L / {aggregate.breakevens}BE
                </span>
              ) : null}
            </div>
          </div>

          {/* Trades on this day */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="section-label">
              <span>صفقات هذا اليوم ({aggregate?.tradeCount ?? 0})</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAddTradeForDate(dateStr)}
              >
                <Plus size={13} />
                صفقة في هذا اليوم
              </button>
            </div>

            {!aggregate || aggregate.trades.length === 0 ? (
              <div
                style={{
                  padding: '22px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-input)',
                  border: '1px dashed var(--border-default)',
                  textAlign: 'center',
                  fontSize: '0.84rem',
                  color: 'var(--text-muted)',
                }}
              >
                لا توجد صفقات مسجلة في هذا اليوم. يمكنك تسجيل صفقة حقيقية أو باك تست أو إضافة ملاحظة دراسة للسوق.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {aggregate.trades.map((trade) => (
                  <button
                    key={trade.id}
                    type="button"
                    className="review-card"
                    style={{ width: '100%' }}
                    onClick={() => onSelectTrade(trade)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <strong className="mono" style={{ fontSize: '0.94rem' }}>
                          {marketMap.get(trade.marketId) ?? trade.marketId}
                        </strong>
                        <DirectionBadge direction={trade.direction} />
                        <ModeBadge mode={trade.mode} />
                        <GradeBadge grade={trade.ict.setupGrade} />
                      </div>
                      <div
                        className={`mono ${
                          trade.outcome === 'win'
                            ? 'text-win'
                            : trade.outcome === 'loss'
                              ? 'text-loss'
                              : ''
                        }`}
                        style={{ fontWeight: 700, fontSize: '0.94rem' }}
                      >
                        {trade.pnl !== null && trade.pnl !== undefined
                          ? formatCurrency(trade.pnl, currency, { signed: true })
                          : trade.rMultiple !== null && trade.rMultiple !== undefined
                            ? formatR(trade.rMultiple)
                            : 'دراسة'}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: '0.76rem',
                        color: 'var(--text-secondary)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        {sessionMap.get(trade.session)} • {strategyMap.get(trade.strategyId) ?? '—'}
                      </span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <OutcomeBadge outcome={trade.outcome} />
                        <ReviewStatusBadge reviewed={trade.reviewStatus === 'reviewed'} />
                      </div>
                    </div>

                    {trade.summary ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {trade.summary}
                      </div>
                    ) : null}

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: '0.72rem',
                        color: 'var(--accent-primary-text)',
                      }}
                    >
                      <BookOpenCheck size={13} />
                      <span>فتح مراجعة ICT/SMC وإرفاق الصور</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Daily Journal Notes */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="section-label">
              <span>ملاحظات وتحليل اليوم</span>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="daily-bias-note">
                الـ Daily Bias / السيولة المستهدفة
              </label>
              <input
                id="daily-bias-note"
                type="text"
                className="input"
                placeholder="مثال: Bullish Draw نحو قمة الأسبوع السابق PWH..."
                value={biasNote}
                onChange={(e) => setBiasNote(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="daily-note-text">
                ملخص الجلسة والانضباط النفسي
              </label>
              <textarea
                id="daily-note-text"
                className="textarea"
                placeholder="كيف كان أداؤك اليوم؟ هل التزمت بالخطة والأوقات المحددة؟"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleSaveNote}>
                <Save size={14} />
                حفظ ملاحظات اليوم
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
