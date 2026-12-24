import { useState } from 'react';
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
import { AlertTriangle, Calendar, Clock, Globe, Layers } from 'lucide-react';
import type {
  AccountSettings,
  MarketDefinition,
  PerformanceBucket,
  StrategyDefinition,
  Trade,
} from '../../types/trade';
import { analyzeByMarket, analyzeByMistake, analyzeBySession, analyzeByStrategy, analyzeByWeekday } from '../../services/analytics';
import { formatCurrency, formatPercent, formatR } from '../../utils/format';
import { EmptyState } from '../common/EmptyState';

interface AnalyticsViewProps {
  trades: Trade[];
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  settings: AccountSettings;
}

type AnalyticsTab = 'sessions' | 'strategies' | 'weekdays' | 'markets' | 'mistakes';

export function AnalyticsView({
  trades,
  markets,
  strategies,
  settings,
}: AnalyticsViewProps) {
  const [tab, setTab] = useState<AnalyticsTab>('sessions');

  const sessions = analyzeBySession(trades);
  const strategyBuckets = analyzeByStrategy(trades, strategies);
  const weekdays = analyzeByWeekday(trades);
  const marketBuckets = analyzeByMarket(trades, markets);
  const mistakes = analyzeByMistake(trades);

  const tabs: { id: AnalyticsTab; label: string; icon: typeof Clock; data: PerformanceBucket[] }[] = [
    { id: 'sessions', label: 'جلسات التداول', icon: Clock, data: sessions },
    { id: 'strategies', label: 'الاستراتيجيات', icon: Layers, data: strategyBuckets },
    { id: 'weekdays', label: 'أيام الأسبوع', icon: Calendar, data: weekdays },
    { id: 'markets', label: 'الأسواق', icon: Globe, data: marketBuckets },
    { id: 'mistakes', label: 'الأخطاء السلوكية', icon: AlertTriangle, data: mistakes },
  ];

  const activeTabInfo = tabs.find((t) => t.id === tab) ?? tabs[0];
  const chartData = activeTabInfo.data.filter((d) => d.trades > 0);
  const metricKey = settings.displayMetric === 'r' ? 'netR' : 'netPnl';

  const bestBucket =
    chartData.length > 0 && tab !== 'mistakes'
      ? chartData.reduce((a, b) => (b.netPnl > a.netPnl ? b : a), chartData[0])
      : null;

  const worstBucket =
    chartData.length > 0
      ? chartData.reduce((a, b) => (b.netPnl < a.netPnl ? b : a), chartData[0])
      : null;

  const totalMistakeCost = mistakes.reduce((sum, m) => sum + (m.netPnl < 0 ? m.netPnl : 0), 0);

  return (
    <div className="animate-fade" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card card-compact">
        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label="أقسام التحليل">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  id={`analytics-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={`seg-btn ${tab === t.id ? 'active-blue' : ''}`}
                  onClick={() => setTab(t.id)}
                >
                  <Icon size={14} />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {tab === 'mistakes' ? (
              <span className="badge badge-loss">
                <span>تكلفة الأخطاء:</span>
                <span className="mono">
                  {formatCurrency(totalMistakeCost, settings.currency, { signed: true })}
                </span>
              </span>
            ) : (
              <>
                {bestBucket && bestBucket.netPnl > 0 ? (
                  <span className="badge badge-win">
                    <span>الأفضل: {bestBucket.label}</span>
                    <span className="mono">
                      ({formatCurrency(bestBucket.netPnl, settings.currency, { signed: true })})
                    </span>
                  </span>
                ) : null}
                {worstBucket && worstBucket.netPnl < 0 ? (
                  <span className="badge badge-loss">
                    <span>الأضعف: {worstBucket.label}</span>
                    <span className="mono">
                      ({formatCurrency(worstBucket.netPnl, settings.currency, { signed: true })})
                    </span>
                  </span>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<activeTabInfo.icon size={20} />}
            title="لا توجد بيانات كافية لهذا القسم"
            description="سجّل صفقات مغلقة أو غيّر فلتر الوضع (حقيقي / باك تست) من الشريط العلوي لعرض التحليل."
          />
        </div>
      ) : (
        <>
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h2 className="card-title">
                  <activeTabInfo.icon size={17} className="text-primary-accent" />
                  تحليل {activeTabInfo.label} ({settings.displayMetric === 'r' ? 'R-Multiple' : settings.currency})
                </h2>
                <p className="card-subtitle">
                  {tab === 'mistakes'
                    ? 'ترتيب الأخطاء حسب الأكثر كلفة على الحساب لمساعدتك في إيقاف النزيف'
                    : 'مقارنة صافي الربح والخسارة ونسبة النجاح ومعامل الربح'}
                </p>
              </div>
            </div>

            <div style={{ width: '100%', height: 290, direction: 'ltr' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 12, right: 16, left: 10, bottom: 8 }}>
                  <CartesianGrid
                    stroke="rgba(148, 163, 184, 0.08)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'IBM Plex Sans Arabic, Inter' }}
                    axisLine={{ stroke: 'rgba(148, 163, 184, 0.14)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                    tickFormatter={(v: number) =>
                      settings.displayMetric === 'r'
                        ? `${v.toFixed(0)}R`
                        : formatCurrency(v, settings.currency, { compact: true })
                    }
                  />
                  <ReferenceLine y={0} stroke="rgba(148, 163, 184, 0.25)" />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.05)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload[0]) return null;
                      const b = payload[0].payload as PerformanceBucket;
                      return (
                        <div className="chart-tooltip" dir="rtl">
                          <div style={{ fontWeight: 700, marginBottom: 2 }}>{b.label}</div>
                          {b.subLabel ? (
                            <div className="text-muted" style={{ fontSize: '0.7rem', marginBottom: 2 }}>
                              {b.subLabel}
                            </div>
                          ) : null}
                          <div className="chart-tooltip-row">
                            <span className="text-muted">صافي $:</span>
                            <span className={`mono ${b.netPnl >= 0 ? 'text-win' : 'text-loss'}`}>
                              {formatCurrency(b.netPnl, settings.currency, { signed: true })}
                            </span>
                          </div>
                          <div className="chart-tooltip-row">
                            <span className="text-muted">صافي R:</span>
                            <span className={`mono ${b.netR >= 0 ? 'text-win' : 'text-loss'}`}>
                              {formatR(b.netR)}
                            </span>
                          </div>
                          <div className="chart-tooltip-row">
                            <span className="text-muted">نسبة النجاح:</span>
                            <span className="mono">{formatPercent(b.winRate)}</span>
                          </div>
                          <div className="chart-tooltip-row">
                            <span className="text-muted">الصفقات:</span>
                            <span className="mono">
                              {b.trades} ({b.wins}W / {b.losses}L)
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey={metricKey} radius={[6, 6, 4, 4]} maxBarSize={54}>
                    {chartData.map((b) => {
                      const val = settings.displayMetric === 'r' ? b.netR : b.netPnl;
                      return (
                        <Cell
                          key={b.key}
                          fill={val > 0 ? '#10b981' : val < 0 ? '#ef4444' : '#64748b'}
                          fillOpacity={0.86}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">الجدول التفصيلي — {activeTabInfo.label}</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>التصنيف</th>
                    <th>الصفقات</th>
                    <th>رابح / خاسر / تعادل</th>
                    <th>نسبة النجاح</th>
                    <th>متوسط R</th>
                    <th>معامل الربح (PF)</th>
                    <th>التوقع / صفقة</th>
                    <th>الصافي</th>
                  </tr>
                </thead>
                <tbody>
                  {activeTabInfo.data.map((b) => (
                    <tr key={b.key}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{b.label}</div>
                        {b.subLabel ? (
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {b.subLabel}
                          </div>
                        ) : null}
                      </td>
                      <td className="mono">{b.trades}</td>
                      <td className="mono">
                        <span className="text-win">{b.wins}</span>
                        <span className="text-muted"> / </span>
                        <span className="text-loss">{b.losses}</span>
                        <span className="text-muted"> / </span>
                        <span className="text-warn">{b.breakevens}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="mono" style={{ minWidth: 42 }}>
                            {b.trades > 0 ? formatPercent(b.winRate, 0) : '—'}
                          </span>
                          <div className="pf-bar" style={{ width: 64 }}>
                            <div
                              className="pf-bar-win"
                              style={{ width: `${b.winRate}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td
                        className={`mono ${
                          b.avgR > 0 ? 'text-win' : b.avgR < 0 ? 'text-loss' : ''
                        }`}
                      >
                        {b.trades > 0 ? formatR(b.avgR) : '—'}
                      </td>
                      <td className="mono">
                        {b.trades === 0
                          ? '—'
                          : b.profitFactor === null
                            ? '∞'
                            : b.profitFactor.toFixed(2)}
                      </td>
                      <td
                        className={`mono ${
                          b.expectancyPnl > 0
                            ? 'text-win'
                            : b.expectancyPnl < 0
                              ? 'text-loss'
                              : ''
                        }`}
                      >
                        {b.trades > 0
                          ? formatCurrency(b.expectancyPnl, settings.currency, { signed: true })
                          : '—'}
                      </td>
                      <td
                        className={`mono ${
                          b.netPnl > 0 ? 'text-win' : b.netPnl < 0 ? 'text-loss' : ''
                        }`}
                        style={{ fontWeight: 700 }}
                      >
                        {b.trades > 0
                          ? settings.displayMetric === 'r'
                            ? formatR(b.netR)
                            : formatCurrency(b.netPnl, settings.currency, { signed: true })
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
