import type {
  MarketDefinition,
  PerformanceBucket,
  StrategyDefinition,
  Trade,
} from '../types/trade';
import { MISTAKE_OPTIONS, TRADING_SESSIONS, WEEKDAY_NAMES_AR } from '../data/constants';
import { parseISODate, toISODate } from '../utils/format';

export interface OverviewMetrics {
  totalTrades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  pending: number;
  winRate: number;
  netPnl: number;
  netR: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  avgWinPnl: number;
  avgLossPnl: number;
  avgR: number;
  expectancyPnl: number;
  maxDrawdownPnl: number;
  maxDrawdownPercent: number;
  bestTradePnl: number | null;
  worstTradePnl: number | null;
  reviewedCount: number;
  reviewRate: number;
  liveCount: number;
  backtestCount: number;
  currentStreak: { type: 'win' | 'loss' | 'none'; count: number };
}

export interface EquityPoint {
  index: number;
  date: string;
  label: string;
  tradeId: string;
  marketId: string;
  tradePnl: number;
  tradeR: number;
  cumulativePnl: number;
  equity: number;
  cumulativeR: number;
  drawdownPnl: number;
  mode: Trade['mode'];
}

export interface WeeklySummary {
  weekKey: string;
  label: string;
  rangeLabel: string;
  startDate: string;
  endDate: string;
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  tradingDays: number;
  winRate: number;
  netPnl: number;
  netR: number;
}

export interface DailyAggregate {
  date: string;
  trades: Trade[];
  tradeCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  pending: number;
  pendingReviewCount: number;
  netPnl: number;
  netR: number;
  winRate: number;
}

export function sortTradesChronologically(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => {
    const dtA = `${a.date}T${a.time || '00:00'}`;
    const dtB = `${b.date}T${b.time || '00:00'}`;
    if (dtA !== dtB) return dtA.localeCompare(dtB);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function getEffectivePnl(trade: Trade): number {
  return typeof trade.pnl === 'number' && !Number.isNaN(trade.pnl) ? trade.pnl : 0;
}

function getEffectiveR(trade: Trade): number {
  return typeof trade.rMultiple === 'number' && !Number.isNaN(trade.rMultiple)
    ? trade.rMultiple
    : 0;
}

export function computeOverviewMetrics(
  trades: Trade[],
  startingBalance = 25000
): OverviewMetrics {
  const closed = trades.filter((t) => t.outcome !== 'pending');
  const winsArr = closed.filter((t) => t.outcome === 'win');
  const lossesArr = closed.filter((t) => t.outcome === 'loss');
  const beArr = closed.filter((t) => t.outcome === 'breakeven');
  const pendingArr = trades.filter((t) => t.outcome === 'pending');

  const grossProfit = closed.reduce((acc, t) => {
    const p = getEffectivePnl(t);
    return p > 0 ? acc + p : acc;
  }, 0);
  const grossLoss = Math.abs(
    closed.reduce((acc, t) => {
      const p = getEffectivePnl(t);
      return p < 0 ? acc + p : acc;
    }, 0)
  );

  const netPnl = closed.reduce((acc, t) => acc + getEffectivePnl(t), 0);
  const rTrades = closed.filter((t) => t.rMultiple !== null && t.rMultiple !== undefined);
  const netR = rTrades.reduce((acc, t) => acc + getEffectiveR(t), 0);
  const avgR = rTrades.length > 0 ? netR / rTrades.length : 0;

  const decidedCount = winsArr.length + lossesArr.length;
  const winRate = decidedCount > 0 ? (winsArr.length / decidedCount) * 100 : 0;
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : 0;

  const pnlValues = closed
    .map((t) => t.pnl)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

  const winningPnls = pnlValues.filter((v) => v > 0);
  const losingPnls = pnlValues.filter((v) => v < 0);

  const avgWinPnl =
    winningPnls.length > 0
      ? winningPnls.reduce((a, b) => a + b, 0) / winningPnls.length
      : 0;
  const avgLossPnl =
    losingPnls.length > 0
      ? Math.abs(losingPnls.reduce((a, b) => a + b, 0) / losingPnls.length)
      : 0;

  const expectancyPnl = closed.length > 0 ? netPnl / closed.length : 0;

  // Drawdown & streak over chronological closed trades
  const ordered = sortTradesChronologically(closed);
  let peakEquity = startingBalance;
  let equity = startingBalance;
  let maxDrawdownPnl = 0;
  let maxDrawdownPercent = 0;

  for (const t of ordered) {
    equity += getEffectivePnl(t);
    if (equity > peakEquity) peakEquity = equity;
    const dd = peakEquity - equity;
    if (dd > maxDrawdownPnl) maxDrawdownPnl = dd;
    const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPercent) maxDrawdownPercent = ddPct;
  }

  let streakType: 'win' | 'loss' | 'none' = 'none';
  let streakCount = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    const o = ordered[i].outcome;
    if (o === 'breakeven') continue;
    if (streakType === 'none') {
      streakType = o === 'win' ? 'win' : 'loss';
      streakCount = 1;
    } else if ((streakType === 'win' && o === 'win') || (streakType === 'loss' && o === 'loss')) {
      streakCount += 1;
    } else {
      break;
    }
  }

  const reviewedCount = trades.filter((t) => t.reviewStatus === 'reviewed').length;
  const liveCount = trades.filter((t) => t.mode === 'live').length;
  const backtestCount = trades.filter((t) => t.mode === 'backtest').length;

  return {
    totalTrades: trades.length,
    closedTrades: closed.length,
    wins: winsArr.length,
    losses: lossesArr.length,
    breakevens: beArr.length,
    pending: pendingArr.length,
    winRate,
    netPnl,
    netR,
    grossProfit,
    grossLoss,
    profitFactor,
    avgWinPnl,
    avgLossPnl,
    avgR,
    expectancyPnl,
    maxDrawdownPnl,
    maxDrawdownPercent,
    bestTradePnl: pnlValues.length > 0 ? Math.max(...pnlValues) : null,
    worstTradePnl: pnlValues.length > 0 ? Math.min(...pnlValues) : null,
    reviewedCount,
    reviewRate: trades.length > 0 ? (reviewedCount / trades.length) * 100 : 0,
    liveCount,
    backtestCount,
    currentStreak: { type: streakType, count: streakCount },
  };
}

export function buildEquityCurve(
  trades: Trade[],
  startingBalance = 25000
): EquityPoint[] {
  const closed = sortTradesChronologically(trades.filter((t) => t.outcome !== 'pending'));
  if (closed.length === 0) return [];

  let cumulativePnl = 0;
  let cumulativeR = 0;
  let peak = startingBalance;

  const points: EquityPoint[] = [
    {
      index: 0,
      date: closed[0].date,
      label: 'البداية',
      tradeId: 'start',
      marketId: '',
      tradePnl: 0,
      tradeR: 0,
      cumulativePnl: 0,
      equity: startingBalance,
      cumulativeR: 0,
      drawdownPnl: 0,
      mode: 'live',
    },
  ];

  closed.forEach((trade, i) => {
    const p = getEffectivePnl(trade);
    const r = getEffectiveR(trade);
    cumulativePnl += p;
    cumulativeR += r;
    const equity = startingBalance + cumulativePnl;
    if (equity > peak) peak = equity;
    const dd = equity - peak; // negative or 0

    points.push({
      index: i + 1,
      date: trade.date,
      label: `${trade.date.slice(5)} #${i + 1}`,
      tradeId: trade.id,
      marketId: trade.marketId,
      tradePnl: p,
      tradeR: r,
      cumulativePnl: Number(cumulativePnl.toFixed(2)),
      equity: Number(equity.toFixed(2)),
      cumulativeR: Number(cumulativeR.toFixed(2)),
      drawdownPnl: Number(dd.toFixed(2)),
      mode: trade.mode,
    });
  });

  return points;
}

function getWeekStartMonday(dateStr: string): Date {
  const d = parseISODate(dateStr);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  return monday;
}

export function buildWeeklySummaries(trades: Trade[], maxWeeks = 8): WeeklySummary[] {
  const map = new Map<
    string,
    {
      monday: Date;
      sunday: Date;
      trades: Trade[];
      days: Set<string>;
    }
  >();

  for (const t of trades) {
    if (t.outcome === 'pending') continue;
    const monday = getWeekStartMonday(t.date);
    const key = toISODate(monday);
    let entry = map.get(key);
    if (!entry) {
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      entry = { monday, sunday, trades: [], days: new Set() };
      map.set(key, entry);
    }
    entry.trades.push(t);
    entry.days.add(t.date);
  }

  const summaries: WeeklySummary[] = Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, entry]) => {
      const wins = entry.trades.filter((t) => t.outcome === 'win').length;
      const losses = entry.trades.filter((t) => t.outcome === 'loss').length;
      const breakevens = entry.trades.filter((t) => t.outcome === 'breakeven').length;
      const netPnl = entry.trades.reduce((acc, t) => acc + getEffectivePnl(t), 0);
      const netR = entry.trades.reduce((acc, t) => acc + getEffectiveR(t), 0);
      const decided = wins + losses;
      const fmt = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;
      return {
        weekKey: key,
        label: fmt(entry.monday),
        rangeLabel: `${fmt(entry.monday)} – ${fmt(entry.sunday)}`,
        startDate: toISODate(entry.monday),
        endDate: toISODate(entry.sunday),
        trades: entry.trades.length,
        wins,
        losses,
        breakevens,
        tradingDays: entry.days.size,
        winRate: decided > 0 ? (wins / decided) * 100 : 0,
        netPnl: Number(netPnl.toFixed(2)),
        netR: Number(netR.toFixed(2)),
      };
    });

  return summaries.slice(-maxWeeks);
}

export function buildDailyMap(trades: Trade[]): Record<string, DailyAggregate> {
  const map: Record<string, DailyAggregate> = {};
  for (const t of trades) {
    if (!map[t.date]) {
      map[t.date] = {
        date: t.date,
        trades: [],
        tradeCount: 0,
        wins: 0,
        losses: 0,
        breakevens: 0,
        pending: 0,
        pendingReviewCount: 0,
        netPnl: 0,
        netR: 0,
        winRate: 0,
      };
    }
    const day = map[t.date];
    day.trades.push(t);
    day.tradeCount += 1;
    if (t.outcome === 'win') day.wins += 1;
    else if (t.outcome === 'loss') day.losses += 1;
    else if (t.outcome === 'breakeven') day.breakevens += 1;
    else day.pending += 1;

    if (t.reviewStatus !== 'reviewed') day.pendingReviewCount += 1;
    if (t.outcome !== 'pending') {
      day.netPnl += getEffectivePnl(t);
      day.netR += getEffectiveR(t);
    }
  }

  for (const day of Object.values(map)) {
    const decided = day.wins + day.losses;
    day.winRate = decided > 0 ? (day.wins / decided) * 100 : 0;
    day.netPnl = Number(day.netPnl.toFixed(2));
    day.netR = Number(day.netR.toFixed(2));
    day.trades.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }
  return map;
}

function summarizeBucket(
  key: string,
  label: string,
  bucketTrades: Trade[],
  subLabel?: string
): PerformanceBucket {
  const closed = bucketTrades.filter((t) => t.outcome !== 'pending');
  const wins = closed.filter((t) => t.outcome === 'win').length;
  const losses = closed.filter((t) => t.outcome === 'loss').length;
  const breakevens = closed.filter((t) => t.outcome === 'breakeven').length;
  const decided = wins + losses;
  const winRate = decided > 0 ? (wins / decided) * 100 : 0;

  let grossProfit = 0;
  let grossLoss = 0;
  let netPnl = 0;
  let netR = 0;
  let rCount = 0;

  for (const t of closed) {
    const p = getEffectivePnl(t);
    netPnl += p;
    if (p > 0) grossProfit += p;
    if (p < 0) grossLoss += Math.abs(p);
    if (t.rMultiple !== null && t.rMultiple !== undefined) {
      netR += t.rMultiple;
      rCount += 1;
    }
  }

  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : 0;

  return {
    key,
    label,
    subLabel,
    trades: closed.length,
    wins,
    losses,
    breakevens,
    winRate,
    netPnl: Number(netPnl.toFixed(2)),
    netR: Number(netR.toFixed(2)),
    avgR: rCount > 0 ? Number((netR / rCount).toFixed(2)) : 0,
    profitFactor,
    expectancyPnl: closed.length > 0 ? Number((netPnl / closed.length).toFixed(2)) : 0,
  };
}

export function analyzeBySession(trades: Trade[]): PerformanceBucket[] {
  return TRADING_SESSIONS.map((s) =>
    summarizeBucket(
      s.id,
      s.name,
      trades.filter((t) => t.session === s.id),
      s.windowLabel
    )
  ).filter((b) => b.trades > 0 || b.key !== 'off_session');
}

export function analyzeByStrategy(
  trades: Trade[],
  strategies: StrategyDefinition[]
): PerformanceBucket[] {
  const known = strategies.map((s) =>
    summarizeBucket(
      s.id,
      s.name,
      trades.filter((t) => t.strategyId === s.id),
      s.description
    )
  );
  const knownIds = new Set(strategies.map((s) => s.id));
  const unclassified = trades.filter((t) => !t.strategyId || !knownIds.has(t.strategyId));
  if (unclassified.length > 0) {
    known.push(summarizeBucket('other', 'غير مصنفة', unclassified));
  }
  return known.sort((a, b) => b.netPnl - a.netPnl);
}

export function analyzeByWeekday(trades: Trade[]): PerformanceBucket[] {
  // Ordered Monday -> Friday (plus Sat/Sun if trades exist)
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order
    .map((dayIdx) => {
      const bucketTrades = trades.filter((t) => parseISODate(t.date).getDay() === dayIdx);
      const info = WEEKDAY_NAMES_AR[dayIdx];
      return summarizeBucket(String(dayIdx), info.label, bucketTrades, info.short);
    })
    .filter((b) => [1, 2, 3, 4, 5].includes(Number(b.key)) || b.trades > 0);
}

export function analyzeByMarket(
  trades: Trade[],
  markets: MarketDefinition[]
): PerformanceBucket[] {
  return markets
    .map((m) =>
      summarizeBucket(
        m.id,
        m.shortLabel,
        trades.filter((t) => t.marketId === m.id),
        m.categoryLabel
      )
    )
    .sort((a, b) => b.netPnl - a.netPnl);
}

export function analyzeByMistake(trades: Trade[]): PerformanceBucket[] {
  const labelMap = new Map(MISTAKE_OPTIONS.map((m) => [m.id, m.label]));
  const ids = new Set<string>();
  for (const t of trades) {
    for (const m of t.mistakes || []) ids.add(m);
  }
  return Array.from(ids)
    .map((id) =>
      summarizeBucket(
        id,
        labelMap.get(id) ?? id,
        trades.filter((t) => (t.mistakes || []).includes(id))
      )
    )
    .sort((a, b) => a.netPnl - b.netPnl); // Most costly first
}
