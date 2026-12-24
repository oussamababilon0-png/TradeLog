import {
  Activity,
  Award,
  BookOpenCheck,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { OverviewMetrics } from '../../services/analytics';
import { formatCurrency, formatPercent, formatR } from '../../utils/format';

interface KpiOverviewProps {
  metrics: OverviewMetrics;
  currency: 'USD' | 'EUR';
  displayMetric: 'pnl' | 'r';
}

function WinRateGauge({ percent }: { percent: number }) {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;
  const color = clamped >= 50 ? 'var(--accent-win)' : 'var(--accent-loss)';

  return (
    <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle
        cx="21"
        cy="21"
        r={radius}
        fill="none"
        stroke="rgba(148, 163, 184, 0.16)"
        strokeWidth="4"
      />
      <circle
        cx="21"
        cy="21"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 21 21)"
        style={{ transition: 'stroke-dashoffset 0.45s ease' }}
      />
    </svg>
  );
}

export function KpiOverview({ metrics, currency, displayMetric }: KpiOverviewProps) {
  const totalGross = metrics.grossProfit + metrics.grossLoss;
  const winRatioPct = totalGross > 0 ? (metrics.grossProfit / totalGross) * 100 : 50;
  const pfDisplay =
    metrics.profitFactor === null ? '∞' : metrics.profitFactor.toFixed(2);

  return (
    <section className="grid-kpi" aria-label="المؤشرات الرئيسية">
      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">
            {displayMetric === 'r' ? 'صافي العائد (R)' : 'صافي الربح / الخسارة'}
          </span>
          <span className={`kpi-icon-wrap ${metrics.netPnl >= 0 ? 'win' : 'loss'}`}>
            <Wallet size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span
            className={`kpi-value ${
              (displayMetric === 'r' ? metrics.netR : metrics.netPnl) >= 0
                ? 'text-win'
                : 'text-loss'
            }`}
          >
            {displayMetric === 'r'
              ? formatR(metrics.netR)
              : formatCurrency(metrics.netPnl, currency, { signed: true })}
          </span>
        </div>
        <div className="kpi-sub">
          <span className="mono">{metrics.closedTrades}</span>
          <span>صفقة مغلقة</span>
          {metrics.currentStreak.count > 0 ? (
            <span
              className={`badge ${
                metrics.currentStreak.type === 'win' ? 'badge-win' : 'badge-loss'
              }`}
              style={{ padding: '1px 6px', fontSize: '0.66rem' }}
            >
              {metrics.currentStreak.type === 'win'
                ? `${metrics.currentStreak.count} ربح متتالي`
                : `${metrics.currentStreak.count} خسارة متتالية`}
            </span>
          ) : null}
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">نسبة النجاح (Win Rate)</span>
          <span className="kpi-icon-wrap primary">
            <Award size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span className="kpi-value">{formatPercent(metrics.winRate)}</span>
          <WinRateGauge percent={metrics.winRate} />
        </div>
        <div className="kpi-sub mono">
          <span className="text-win">{metrics.wins}W</span>
          <span>•</span>
          <span className="text-loss">{metrics.losses}L</span>
          <span>•</span>
          <span className="text-warn">{metrics.breakevens}BE</span>
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">معامل الربح (Profit Factor)</span>
          <span className="kpi-icon-wrap win">
            <Activity size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span
            className={`kpi-value ${
              metrics.profitFactor === null || metrics.profitFactor >= 1.5
                ? 'text-win'
                : metrics.profitFactor >= 1
                  ? 'text-warn'
                  : 'text-loss'
            }`}
          >
            {pfDisplay}
          </span>
        </div>
        <div className="pf-bar" aria-hidden="true">
          <div className="pf-bar-win" style={{ width: `${winRatioPct}%` }} />
          <div className="pf-bar-loss" style={{ width: `${100 - winRatioPct}%` }} />
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">متوسط R / التوقع</span>
          <span className="kpi-icon-wrap primary">
            <TrendingUp size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span className={`kpi-value ${metrics.avgR >= 0 ? 'text-win' : 'text-loss'}`}>
            {formatR(metrics.avgR)}
          </span>
        </div>
        <div className="kpi-sub">
          <span>متوسط الصفقة:</span>
          <span className={`mono ${metrics.expectancyPnl >= 0 ? 'text-win' : 'text-loss'}`}>
            {formatCurrency(metrics.expectancyPnl, currency, { signed: true })}
          </span>
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">أقصى تراجع (Drawdown)</span>
          <span className="kpi-icon-wrap loss">
            <TrendingDown size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span className="kpi-value text-loss">
            {metrics.maxDrawdownPnl > 0
              ? `-${formatCurrency(metrics.maxDrawdownPnl, currency)}`
              : formatCurrency(0, currency)}
          </span>
        </div>
        <div className="kpi-sub">
          <ShieldAlert size={12} className="text-muted" />
          <span className="mono">{formatPercent(metrics.maxDrawdownPercent, 2)}</span>
          <span>من القمة</span>
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-top">
          <span className="kpi-label">توازن الأوضاع والمراجعة</span>
          <span className="kpi-icon-wrap warn">
            <BookOpenCheck size={15} />
          </span>
        </div>
        <div className="kpi-body">
          <span className="kpi-value">{formatPercent(metrics.reviewRate, 0)}</span>
          <span className="badge badge-warn" style={{ fontSize: '0.67rem' }}>
            {metrics.reviewedCount}/{metrics.totalTrades} تمت
          </span>
        </div>
        <div className="kpi-sub">
          <span className="text-primary-accent mono">{metrics.liveCount} حقيقي</span>
          <span>•</span>
          <span className="text-info mono">{metrics.backtestCount} باك تست</span>
        </div>
      </div>
    </section>
  );
}
