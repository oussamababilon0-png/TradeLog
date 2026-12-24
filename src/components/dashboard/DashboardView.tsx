import { ArrowLeft, BookOpenCheck, Clock, Layers } from 'lucide-react';
import type {
  ActiveView,
  AccountSettings,
  MarketDefinition,
  StrategyDefinition,
  Trade,
} from '../../types/trade';
import { analyzeBySession, analyzeByStrategy, buildDailyMap, buildEquityCurve, buildWeeklySummaries, computeOverviewMetrics } from '../../services/analytics';
import { KpiOverview } from './KpiOverview';
import { EquityCurveCard } from './EquityCurveCard';
import { WeeklyStatsCard } from './WeeklyStatsCard';
import { CalendarView } from '../calendar/CalendarView';
import { DirectionBadge, GradeBadge, ModeBadge, ReviewStatusBadge } from '../common/Badges';
import { formatCurrency, formatPercent, formatR } from '../../utils/format';

interface DashboardViewProps {
  trades: Trade[];
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  settings: AccountSettings;
  onSelectDate: (dateStr: string) => void;
  onSelectTrade: (trade: Trade) => void;
  onNavigate: (view: ActiveView) => void;
}

export function DashboardView({
  trades,
  markets,
  strategies,
  settings,
  onSelectDate,
  onSelectTrade,
  onNavigate,
}: DashboardViewProps) {
  const metrics = computeOverviewMetrics(trades, settings.startingBalance);
  const equityPoints = buildEquityCurve(trades, settings.startingBalance);
  const weeklySummaries = buildWeeklySummaries(trades, 8);
  const dailyMap = buildDailyMap(trades);
  const sessions = analyzeBySession(trades);
  const strategyBuckets = analyzeByStrategy(trades, strategies);

  const marketMap = new Map(markets.map((m) => [m.id, m.shortLabel]));
  const strategyMap = new Map(strategies.map((s) => [s.id, s.name]));

  const recentTrades = [...trades]
    .sort((a, b) => `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`))
    .slice(0, 6);

  const handleEquityPointClick = (tradeId: string) => {
    const found = trades.find((t) => t.id === tradeId);
    if (found) onSelectTrade(found);
  };

  return (
    <div className="animate-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 1. TradeZella-inspired KPI Overview */}
      <KpiOverview
        metrics={metrics}
        currency={settings.currency}
        displayMetric={settings.displayMetric}
      />

      {/* 2. EQUITY CURVE — Strictly placed BEFORE Weekly Performance Statistics (Requirement #5) */}
      <EquityCurveCard
        points={equityPoints}
        startingBalance={settings.startingBalance}
        currency={settings.currency}
        displayMetric={settings.displayMetric}
        onPointClick={handleEquityPointClick}
      />

      {/* 3. WEEKLY PERFORMANCE STATISTICS — Directly AFTER Equity Curve */}
      <WeeklyStatsCard
        weeks={weeklySummaries}
        currency={settings.currency}
        displayMetric={settings.displayMetric}
      />

      {/* 4. Interactive Calendar Preview + Session/Strategy Snapshots */}
      <div className="grid-dashboard-bottom">
        <CalendarView
          dailyMap={dailyMap}
          currency={settings.currency}
          displayMetric={settings.displayMetric}
          compact
          onSelectDate={onSelectDate}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card card-compact">
            <div className="card-header">
              <h2 className="card-title">
                <Clock size={16} className="text-info" />
                أداء الجلسات (Sessions)
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('analytics')}
              >
                التفاصيل
                <ArrowLeft size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessions.length === 0 ? (
                <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                  لا توجد بيانات جلسات بعد.
                </div>
              ) : (
                sessions.slice(0, 4).map((s) => (
                  <div
                    key={s.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.83rem', fontWeight: 600 }}>{s.label}</div>
                      <div className="mono text-muted" style={{ fontSize: '0.7rem' }}>
                        {s.trades} صفقة • {formatPercent(s.winRate, 0)} نجاح
                      </div>
                    </div>
                    <div
                      className={`mono ${
                        s.netPnl > 0 ? 'text-win' : s.netPnl < 0 ? 'text-loss' : ''
                      }`}
                      style={{ fontWeight: 700, fontSize: '0.86rem' }}
                    >
                      {settings.displayMetric === 'r'
                        ? formatR(s.netR)
                        : formatCurrency(s.netPnl, settings.currency, { signed: true })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="card card-compact">
            <div className="card-header">
              <h2 className="card-title">
                <Layers size={16} className="text-primary-accent" />
                أفضل الاستراتيجيات
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('analytics')}
              >
                عرض الكل
                <ArrowLeft size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {strategyBuckets.filter((s) => s.trades > 0).length === 0 ? (
                <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                  لا توجد استراتيجيات مسجلة بعد.
                </div>
              ) : (
                strategyBuckets
                  .filter((s) => s.trades > 0)
                  .slice(0, 3)
                  .map((s) => (
                    <div
                      key={s.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.83rem', fontWeight: 600 }}>{s.label}</div>
                        <div className="mono text-muted" style={{ fontSize: '0.7rem' }}>
                          {s.trades} صفقة • PF{' '}
                          {s.profitFactor === null ? '∞' : s.profitFactor.toFixed(2)}
                        </div>
                      </div>
                      <div
                        className={`mono ${
                          s.netPnl > 0 ? 'text-win' : s.netPnl < 0 ? 'text-loss' : ''
                        }`}
                        style={{ fontWeight: 700, fontSize: '0.86rem' }}
                      >
                        {settings.displayMetric === 'r'
                          ? formatR(s.netR)
                          : formatCurrency(s.netPnl, settings.currency, { signed: true })}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 5. Recent Trades & Review Queue */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <BookOpenCheck size={17} className="text-warn" />
              أحدث الصفقات والمراجعات
            </h2>
            <p className="card-subtitle">
              انقر على أي صفقة لفتح مراجعة ICT/SMC أو إرفاق لقطات الشاشة
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('review')}
            >
              قائمة المراجعة
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('trades')}
            >
              السجل الكامل
              <ArrowLeft size={13} />
            </button>
          </div>
        </div>

        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>السوق</th>
                <th>النوع</th>
                <th>الاتجاه</th>
                <th>الاستراتيجية</th>
                <th>التقييم</th>
                <th>النتيجة</th>
                <th>المراجعة</th>
              </tr>
            </thead>
            <tbody>
              {recentTrades.map((t) => (
                <tr key={t.id} className="clickable" onClick={() => onSelectTrade(t)}>
                  <td className="mono text-secondary">{t.date}</td>
                  <td>
                    <strong className="mono">{marketMap.get(t.marketId) ?? t.marketId}</strong>
                  </td>
                  <td>
                    <ModeBadge mode={t.mode} />
                  </td>
                  <td>
                    <DirectionBadge direction={t.direction} />
                  </td>
                  <td>{strategyMap.get(t.strategyId) ?? '—'}</td>
                  <td>
                    <GradeBadge grade={t.ict.setupGrade} />
                  </td>
                  <td
                    className={`mono ${
                      t.outcome === 'win'
                        ? 'text-win'
                        : t.outcome === 'loss'
                          ? 'text-loss'
                          : 'text-muted'
                    }`}
                    style={{ fontWeight: 700 }}
                  >
                    {t.outcome === 'pending'
                      ? 'دراسة'
                      : settings.displayMetric === 'r'
                        ? formatR(t.rMultiple)
                        : formatCurrency(t.pnl, settings.currency, { signed: true })}
                  </td>
                  <td>
                    <ReviewStatusBadge reviewed={t.reviewStatus === 'reviewed'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mobile-trade-list">
          {recentTrades.map((t) => (
            <button
              key={t.id}
              type="button"
              className="mobile-trade-card"
              onClick={() => onSelectTrade(t)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <strong className="mono">{marketMap.get(t.marketId) ?? t.marketId}</strong>
                  <DirectionBadge direction={t.direction} />
                  <ModeBadge mode={t.mode} />
                </div>
                <span
                  className={`mono ${
                    t.outcome === 'win' ? 'text-win' : t.outcome === 'loss' ? 'text-loss' : ''
                  }`}
                  style={{ fontWeight: 700 }}
                >
                  {t.outcome === 'pending'
                    ? 'دراسة'
                    : formatCurrency(t.pnl, settings.currency, { signed: true })}
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                }}
              >
                <span className="mono">{t.date}</span>
                <ReviewStatusBadge reviewed={t.reviewStatus === 'reviewed'} />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
