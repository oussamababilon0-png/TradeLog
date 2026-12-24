import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarRange } from 'lucide-react';
import type { WeeklySummary } from '../../services/analytics';
import { formatCurrency, formatPercent, formatR } from '../../utils/format';

interface WeeklyStatsCardProps {
  weeks: WeeklySummary[];
  currency: 'USD' | 'EUR';
  displayMetric: 'pnl' | 'r';
}

export function WeeklyStatsCard({ weeks, currency, displayMetric }: WeeklyStatsCardProps) {
  const bestWeek = weeks.length
    ? weeks.reduce((best, w) => (w.netPnl > best.netPnl ? w : best), weeks[0])
    : null;
  const totalWeeklyWinCount = weeks.filter((w) => w.netPnl > 0).length;

  return (
    <section className="card" aria-label="إحصائيات الأداء الأسبوعي">
      <div className="card-header">
        <div className="card-title-group">
          <h2 className="card-title">
            <CalendarRange size={17} className="text-info" />
            إحصائيات الأداء الأسبوعي
          </h2>
          <p className="card-subtitle">
            ملخص الأرباح والخسائر ونسبة النجاح لكل أسبوع تداول
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-win">
            {totalWeeklyWinCount}/{weeks.length} أسابيع رابحة
          </span>
          {bestWeek && bestWeek.netPnl > 0 ? (
            <span className="badge">
              أفضل أسبوع:{' '}
              <span className="mono text-win">
                {formatCurrency(bestWeek.netPnl, currency, { signed: true })}
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {weeks.length === 0 ? (
        <div className="empty-state" style={{ padding: '24px 16px' }}>
          <span style={{ fontSize: '0.84rem' }}>لا توجد بيانات أسبوعية كافية بعد.</span>
        </div>
      ) : (
        <>
          <div style={{ width: '100%', height: 195, direction: 'ltr' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 8, right: 10, left: 6, bottom: 2 }}>
                <CartesianGrid
                  stroke="rgba(148, 163, 184, 0.08)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: 'rgba(148, 163, 184, 0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                  tickFormatter={(v: number) =>
                    displayMetric === 'r'
                      ? `${v.toFixed(0)}R`
                      : formatCurrency(v, currency, { compact: true })
                  }
                />
                <ReferenceLine y={0} stroke="rgba(148, 163, 184, 0.25)" />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.05)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload[0]) return null;
                    const w = payload[0].payload as WeeklySummary;
                    return (
                      <div className="chart-tooltip" dir="rtl">
                        <div style={{ fontWeight: 700, marginBottom: 2 }}>
                          أسبوع {w.rangeLabel}
                        </div>
                        <div className="chart-tooltip-row">
                          <span className="text-muted">الصافي:</span>
                          <span className={`mono ${w.netPnl >= 0 ? 'text-win' : 'text-loss'}`}>
                            {formatCurrency(w.netPnl, currency, { signed: true })}
                          </span>
                        </div>
                        <div className="chart-tooltip-row">
                          <span className="text-muted">العائد (R):</span>
                          <span className={`mono ${w.netR >= 0 ? 'text-win' : 'text-loss'}`}>
                            {formatR(w.netR)}
                          </span>
                        </div>
                        <div className="chart-tooltip-row">
                          <span className="text-muted">نسبة النجاح:</span>
                          <span className="mono">{formatPercent(w.winRate)}</span>
                        </div>
                        <div className="chart-tooltip-row">
                          <span className="text-muted">الصفقات / الأيام:</span>
                          <span className="mono">
                            {w.trades} صفقة • {w.tradingDays} يوم
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey={displayMetric === 'r' ? 'netR' : 'netPnl'}
                  radius={[6, 6, 4, 4]}
                  maxBarSize={44}
                >
                  {weeks.map((w) => {
                    const v = displayMetric === 'r' ? w.netR : w.netPnl;
                    return (
                      <Cell
                        key={w.weekKey}
                        fill={v > 0 ? '#10b981' : v < 0 ? '#ef4444' : '#64748b'}
                        fillOpacity={0.85}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="weekly-grid">
            {weeks.slice(-5).map((w) => {
              const cls = w.netPnl > 0 ? 'win' : w.netPnl < 0 ? 'loss' : '';
              return (
                <div key={w.weekKey} className={`week-card ${cls}`}>
                  <div className="week-card-top">
                    <span>{w.rangeLabel}</span>
                    <span className="mono">{w.tradingDays} أيام</span>
                  </div>
                  <div
                    className={`week-card-pnl ${
                      w.netPnl > 0 ? 'text-win' : w.netPnl < 0 ? 'text-loss' : ''
                    }`}
                  >
                    {displayMetric === 'r'
                      ? formatR(w.netR)
                      : formatCurrency(w.netPnl, currency, { signed: true })}
                  </div>
                  <div className="week-card-meta">
                    <span>
                      {w.wins}W / {w.losses}L
                    </span>
                    <span className="mono">{formatPercent(w.winRate, 0)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
