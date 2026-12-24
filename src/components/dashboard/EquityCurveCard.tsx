import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LineChart as LineChartIcon } from 'lucide-react';
import type { EquityPoint } from '../../services/analytics';
import { formatCurrency, formatR } from '../../utils/format';

interface EquityCurveCardProps {
  points: EquityPoint[];
  startingBalance: number;
  currency: 'USD' | 'EUR';
  displayMetric: 'pnl' | 'r';
  onPointClick?: (tradeId: string) => void;
}

type CurveViewMode = 'equity' | 'pnl' | 'r';

export function EquityCurveCard({
  points,
  startingBalance,
  currency,
  displayMetric,
  onPointClick,
}: EquityCurveCardProps) {
  const [viewMode, setViewMode] = useState<CurveViewMode>(
    displayMetric === 'r' ? 'r' : 'equity'
  );

  const lastPoint = points[points.length - 1];
  const isPositive = useMemo(() => {
    if (!lastPoint) return true;
    if (viewMode === 'r') return lastPoint.cumulativeR >= 0;
    return lastPoint.cumulativePnl >= 0;
  }, [lastPoint, viewMode]);

  const strokeColor = isPositive ? '#10b981' : '#ef4444';
  const dataKey =
    viewMode === 'equity' ? 'equity' : viewMode === 'pnl' ? 'cumulativePnl' : 'cumulativeR';
  const baseline = viewMode === 'equity' ? startingBalance : 0;

  return (
    <section className="card" aria-label="منحنى نمو الحساب">
      <div className="card-header">
        <div className="card-title-group">
          <h2 className="card-title">
            <LineChartIcon size={17} className="text-primary-accent" />
            منحنى نمو الحساب (Equity Curve)
          </h2>
          <p className="card-subtitle">
            التطور التراكمي للرصيد عبر الصفقات المغلقة — يظهر أولاً لتقييم استقرار الأداء قبل الإحصائيات الأسبوعية
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {lastPoint ? (
            <div
              className="mono"
              style={{
                fontSize: '0.96rem',
                fontWeight: 700,
                color: isPositive ? 'var(--accent-win-text)' : 'var(--accent-loss-text)',
              }}
            >
              {viewMode === 'equity'
                ? formatCurrency(lastPoint.equity, currency)
                : viewMode === 'pnl'
                  ? formatCurrency(lastPoint.cumulativePnl, currency, { signed: true })
                  : formatR(lastPoint.cumulativeR)}
            </div>
          ) : null}

          <div className="segmented" role="tablist" aria-label="نمط منحنى النمو">
            <button
              type="button"
              className={`seg-btn ${viewMode === 'equity' ? 'active' : ''}`}
              onClick={() => setViewMode('equity')}
            >
              الرصيد
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === 'pnl' ? 'active' : ''}`}
              onClick={() => setViewMode('pnl')}
            >
              صافي $
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === 'r' ? 'active' : ''}`}
              onClick={() => setViewMode('r')}
            >
              تراكمي R
            </button>
          </div>
        </div>
      </div>

      {points.length <= 1 ? (
        <div className="empty-state" style={{ padding: '28px 16px' }}>
          <div style={{ fontSize: '0.86rem' }}>
            أضف صفقة مغلقة واحدة على الأقل لعرض منحنى نمو الحساب.
          </div>
        </div>
      ) : (
        <div style={{ width: '100%', height: 295, direction: 'ltr' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{ top: 12, right: 36, left: 6, bottom: 4 }}
              onClick={(state) => {
                const payload = (state as { activePayload?: { payload?: EquityPoint }[] })
                  ?.activePayload?.[0]?.payload;
                if (payload && payload.tradeId !== 'start' && onPointClick) {
                  onPointClick(payload.tradeId);
                }
              }}
            >
              <defs>
                <linearGradient id="equityAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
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
                minTickGap={26}
              />
              <YAxis
                tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
                width={66}
                domain={['auto', 'auto']}
                tickFormatter={(val: number) =>
                  viewMode === 'r'
                    ? `${val.toFixed(0)}R`
                    : formatCurrency(val, currency, { compact: true })
                }
              />
              <ReferenceLine
                y={baseline}
                stroke="rgba(148, 163, 184, 0.3)"
                strokeDasharray="4 4"
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload[0]) return null;
                  const p = payload[0].payload as EquityPoint;
                  return (
                    <div className="chart-tooltip" dir="rtl">
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
                        {p.tradeId === 'start' ? 'بداية الحساب' : `${p.marketId} — ${p.date}`}
                      </div>
                      {p.tradeId !== 'start' ? (
                        <div className="chart-tooltip-row">
                          <span className="text-muted">نتيجة الصفقة:</span>
                          <span className={`mono ${p.tradePnl >= 0 ? 'text-win' : 'text-loss'}`}>
                            {formatCurrency(p.tradePnl, currency, { signed: true })} ({formatR(p.tradeR)})
                          </span>
                        </div>
                      ) : null}
                      <div className="chart-tooltip-row">
                        <span className="text-muted">الرصيد:</span>
                        <span className="mono">{formatCurrency(p.equity, currency)}</span>
                      </div>
                      <div className="chart-tooltip-row">
                        <span className="text-muted">التراكمي:</span>
                        <span className={`mono ${p.cumulativePnl >= 0 ? 'text-win' : 'text-loss'}`}>
                          {formatCurrency(p.cumulativePnl, currency, { signed: true })}
                        </span>
                      </div>
                      {p.drawdownPnl < 0 ? (
                        <div className="chart-tooltip-row">
                          <span className="text-muted">التراجع عن القمة:</span>
                          <span className="mono text-loss">
                            {formatCurrency(p.drawdownPnl, currency, { signed: true })}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey={dataKey}
                stroke={strokeColor}
                strokeWidth={2.4}
                fill="url(#equityAreaGrad)"
                activeDot={{ r: 5, fill: strokeColor, stroke: '#080b10', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
