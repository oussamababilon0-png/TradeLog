import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import type {
  AccountSettings,
  MarketDefinition,
  StrategyDefinition,
  Trade,
} from '../../types/trade';
import { MISTAKE_OPTIONS, TRADING_SESSIONS } from '../../data/constants';
import { formatCurrency, formatR } from '../../utils/format';
import {
  DirectionBadge,
  GradeBadge,
  ModeBadge,
  OutcomeBadge,
  ReviewStatusBadge,
} from '../common/Badges';
import { EmptyState } from '../common/EmptyState';

interface ReviewQueueViewProps {
  trades: Trade[];
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  settings: AccountSettings;
  onSelectTrade: (trade: Trade) => void;
}

type ReviewFilterTab = 'pending' | 'aplus' | 'mistakes' | 'reviewed';

export function ReviewQueueView({
  trades,
  markets,
  strategies,
  settings,
  onSelectTrade,
}: ReviewQueueViewProps) {
  const [tab, setTab] = useState<ReviewFilterTab>('pending');

  const marketMap = new Map(markets.map((m) => [m.id, m.shortLabel]));
  const strategyMap = new Map(strategies.map((s) => [s.id, s.name]));
  const sessionMap = new Map(TRADING_SESSIONS.map((s) => [s.id, s.name]));
  const mistakeMap = new Map(MISTAKE_OPTIONS.map((m) => [m.id, m.label]));

  const pendingList = useMemo(() => trades.filter((t) => t.reviewStatus === 'pending'), [trades]);
  const aplusList = useMemo(() => trades.filter((t) => t.ict.setupGrade === 'A+'), [trades]);
  const mistakesList = useMemo(() => trades.filter((t) => t.mistakes.length > 0), [trades]);
  const reviewedList = useMemo(() => trades.filter((t) => t.reviewStatus === 'reviewed'), [trades]);

  const activeList =
    tab === 'pending'
      ? pendingList
      : tab === 'aplus'
        ? aplusList
        : tab === 'mistakes'
          ? mistakesList
          : reviewedList;

  const progressPct =
    trades.length > 0 ? Math.round((reviewedList.length / trades.length) * 100) : 0;

  return (
    <div className="animate-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Progress & Filter Header */}
      <section className="card card-compact">
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="تصنيف المراجعة">
            <button
              type="button"
              className={`seg-btn ${tab === 'pending' ? 'active-blue' : ''}`}
              onClick={() => setTab('pending')}
            >
              <BookOpenCheck size={14} />
              بانتظار المراجعة ({pendingList.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${tab === 'aplus' ? 'active-blue' : ''}`}
              onClick={() => setTab('aplus')}
            >
              <Sparkles size={14} />
              نماذج A+ ({aplusList.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${tab === 'mistakes' ? 'active-blue' : ''}`}
              onClick={() => setTab('mistakes')}
            >
              <AlertTriangle size={14} />
              فيها أخطاء ({mistakesList.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${tab === 'reviewed' ? 'active-blue' : ''}`}
              onClick={() => setTab('reviewed')}
            >
              <CheckCircle2 size={14} />
              تمت مراجعتها ({reviewedList.length})
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              نسبة المراجعة
            </span>
            <div className="pf-bar" style={{ width: 90, height: 6 }}>
              <div className="pf-bar-win" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="mono text-win" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
              {progressPct}%
            </span>
          </div>
        </div>
      </section>

      {activeList.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<CheckCircle2 size={22} className="text-win" />}
            title="لا توجد صفقات في هذا القسم حالياً"
            description="جميع الصفقات المطلوبة هنا تمت مراجعتها أو لا يوجد ما يطابق الفلتر الحالي."
          />
        </div>
      ) : (
        <div className="review-card-grid">
          {activeList.map((trade) => {
            const checklist = trade.ict.checklist ?? [];
            const done = checklist.filter((i) => i.checked).length;
            const pct = checklist.length > 0 ? Math.round((done / checklist.length) * 100) : 0;

            return (
              <button
                key={trade.id}
                type="button"
                className="review-card"
                onClick={() => onSelectTrade(trade)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong className="mono" style={{ fontSize: '0.96rem' }}>
                      {marketMap.get(trade.marketId) ?? trade.marketId}
                    </strong>
                    <DirectionBadge direction={trade.direction} />
                    <ModeBadge mode={trade.mode} />
                    <GradeBadge grade={trade.ict.setupGrade} />
                  </div>
                  <span
                    className={`mono ${
                      trade.outcome === 'win'
                        ? 'text-win'
                        : trade.outcome === 'loss'
                          ? 'text-loss'
                          : ''
                    }`}
                    style={{ fontWeight: 700, fontSize: '0.92rem' }}
                  >
                    {trade.outcome === 'pending'
                      ? 'دراسة'
                      : settings.displayMetric === 'r'
                        ? formatR(trade.rMultiple)
                        : formatCurrency(trade.pnl, settings.currency, { signed: true })}
                  </span>
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <span className="mono">{trade.date}</span> • {sessionMap.get(trade.session)} •{' '}
                  {strategyMap.get(trade.strategyId) ?? '—'}
                </div>

                {trade.summary ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', lineHeight: 1.45 }}>
                    {trade.summary}
                  </div>
                ) : null}

                {/* ICT Tags */}
                <div className="chip-group">
                  {(trade.ict.liquiditySweep ?? []).slice(0, 2).map((liq) => (
                    <span key={liq} className="badge badge-info" style={{ fontSize: '0.66rem' }}>
                      {liq}
                    </span>
                  ))}
                  {(trade.ict.pdArrays ?? []).slice(0, 2).map((pd) => (
                    <span key={pd} className="badge badge-primary" style={{ fontSize: '0.66rem' }}>
                      {pd}
                    </span>
                  ))}
                  {trade.mistakes.slice(0, 2).map((m) => (
                    <span key={m} className="badge badge-loss" style={{ fontSize: '0.66rem' }}>
                      {mistakeMap.get(m) ?? m}
                    </span>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 6, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.73rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ReviewStatusBadge reviewed={trade.reviewStatus === 'reviewed'} />
                    <OutcomeBadge outcome={trade.outcome} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
                    {trade.attachmentIds.length > 0 ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <ImageIcon size={12} />
                        {trade.attachmentIds.length}
                      </span>
                    ) : null}
                    <span className="mono">ICT {pct}%</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
