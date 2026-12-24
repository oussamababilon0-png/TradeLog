import { useMemo, useState } from 'react';
import { Image as ImageIcon, Plus, Search, SlidersHorizontal } from 'lucide-react';
import type {
  AccountSettings,
  MarketDefinition,
  StrategyDefinition,
  Trade,
} from '../../types/trade';
import { TRADING_SESSIONS } from '../../data/constants';
import { formatCurrency, formatR } from '../../utils/format';
import {
  DirectionBadge,
  GradeBadge,
  ModeBadge,
  OutcomeBadge,
  ReviewStatusBadge,
} from '../common/Badges';
import { EmptyState } from '../common/EmptyState';

interface TradesViewProps {
  trades: Trade[];
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  settings: AccountSettings;
  onSelectTrade: (trade: Trade) => void;
  onNewTrade: () => void;
}

export function TradesView({
  trades,
  markets,
  strategies,
  settings,
  onSelectTrade,
  onNewTrade,
}: TradesViewProps) {
  const [query, setQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('all');
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [strategyFilter, setStrategyFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'pnl_desc' | 'pnl_asc'>('date_desc');

  const marketMap = new Map(markets.map((m) => [m.id, m.shortLabel]));
  const strategyMap = new Map(strategies.map((s) => [s.id, s.name]));
  const sessionMap = new Map(TRADING_SESSIONS.map((s) => [s.id, s.name]));

  const visibleTrades = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = trades.filter((t) => {
      if (outcomeFilter !== 'all' && t.outcome !== outcomeFilter) return false;
      if (sessionFilter !== 'all' && t.session !== sessionFilter) return false;
      if (strategyFilter !== 'all' && t.strategyId !== strategyFilter) return false;
      if (q) {
        const hay = [
          t.marketId,
          marketMap.get(t.marketId) ?? '',
          strategyMap.get(t.strategyId) ?? '',
          t.summary ?? '',
          t.ict.killzone ?? '',
          t.date,
          ...(t.ict.pdArrays ?? []),
          ...(t.ict.liquiditySweep ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'date_asc') {
        return `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`);
      }
      if (sortBy === 'pnl_desc') {
        return (b.pnl ?? -Infinity) - (a.pnl ?? -Infinity);
      }
      if (sortBy === 'pnl_asc') {
        return (a.pnl ?? Infinity) - (b.pnl ?? Infinity);
      }
      return `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`);
    });
  }, [trades, query, outcomeFilter, sessionFilter, strategyFilter, sortBy, marketMap, strategyMap]);

  return (
    <div className="animate-fade" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="card card-compact">
        <div className="toolbar">
          <div className="toolbar-group" style={{ flex: 1 }}>
            <div className="input-search-wrap" style={{ flex: 1, maxWidth: 290 }}>
              <Search size={15} />
              <input
                id="trades-search-input"
                type="text"
                className="input"
                placeholder="ابحث بالسوق، النموذج، FVG، التاريخ..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <select
              className="select"
              style={{ width: 'auto', minWidth: 120 }}
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              aria-label="تصفية حسب النتيجة"
            >
              <option value="all">كل النتائج</option>
              <option value="win">رابحة</option>
              <option value="loss">خاسرة</option>
              <option value="breakeven">تعادل</option>
              <option value="pending">قيد الدراسة</option>
            </select>

            <select
              className="select"
              style={{ width: 'auto', minWidth: 125 }}
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              aria-label="تصفية حسب الجلسة"
            >
              <option value="all">كل الجلسات</option>
              {TRADING_SESSIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: 'auto', minWidth: 145 }}
              value={strategyFilter}
              onChange={(e) => setStrategyFilter(e.target.value)}
              aria-label="تصفية حسب الاستراتيجية"
            >
              <option value="all">كل الاستراتيجيات</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="toolbar-group">
            <select
              className="select"
              style={{ width: 'auto', minWidth: 140 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="الترتيب"
            >
              <option value="date_desc">الأحدث أولاً</option>
              <option value="date_asc">الأقدم أولاً</option>
              <option value="pnl_desc">الأعلى ربحاً</option>
              <option value="pnl_asc">الأعلى خسارة</option>
            </select>

            <span className="badge mono">{visibleTrades.length} صفقة</span>
          </div>
        </div>
      </section>

      <section className="card">
        {visibleTrades.length === 0 ? (
          <EmptyState
            icon={<SlidersHorizontal size={20} />}
            title="لا توجد صفقات مطابقة"
            description="جرّب تعديل فلاتر البحث أو قم بتسجيل صفقة جديدة (تداول حقيقي أو باك تست)."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={onNewTrade}>
                <Plus size={14} />
                تسجيل صفقة جديدة
              </button>
            }
          />
        ) : (
          <>
            <div className="table-wrap desktop-table-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>السوق</th>
                    <th>الوضع</th>
                    <th>الاتجاه</th>
                    <th>الجلسة</th>
                    <th>الاستراتيجية</th>
                    <th>ICT / التقييم</th>
                    <th>الصافي / R</th>
                    <th>النتيجة</th>
                    <th>المراجعة</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTrades.map((t) => (
                    <tr key={t.id} className="clickable" onClick={() => onSelectTrade(t)}>
                      <td className="mono text-secondary" style={{ whiteSpace: 'nowrap' }}>
                        {t.date}
                        {t.time ? (
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {t.time}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <strong className="mono">{marketMap.get(t.marketId) ?? t.marketId}</strong>
                        {t.attachmentIds.length > 0 ? (
                          <span
                            className="text-info"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginRight: 6, fontSize: '0.7rem' }}
                            title={`${t.attachmentIds.length} صور مرفقة`}
                          >
                            <ImageIcon size={12} />
                            {t.attachmentIds.length}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <ModeBadge mode={t.mode} />
                      </td>
                      <td>
                        <DirectionBadge direction={t.direction} />
                      </td>
                      <td>{sessionMap.get(t.session)}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{strategyMap.get(t.strategyId) ?? '—'}</div>
                        {t.summary ? (
                          <div
                            className="text-muted"
                            style={{
                              fontSize: '0.72rem',
                              maxWidth: 220,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {t.summary}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <GradeBadge grade={t.ict.setupGrade} />
                          {(t.ict.pdArrays ?? []).slice(0, 1).map((pd) => (
                            <span key={pd} className="badge" style={{ fontSize: '0.64rem' }}>
                              {pd}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="mono">
                        <div
                          className={
                            t.outcome === 'win'
                              ? 'text-win'
                              : t.outcome === 'loss'
                                ? 'text-loss'
                                : 'text-secondary'
                          }
                          style={{ fontWeight: 700 }}
                        >
                          {t.outcome === 'pending'
                            ? '—'
                            : formatCurrency(t.pnl, settings.currency, { signed: true })}
                        </div>
                        {t.rMultiple !== null && t.rMultiple !== undefined ? (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {formatR(t.rMultiple)}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <OutcomeBadge outcome={t.outcome} />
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
              {visibleTrades.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="mobile-trade-card"
                  onClick={() => onSelectTrade(t)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong className="mono">{marketMap.get(t.marketId) ?? t.marketId}</strong>
                      <DirectionBadge direction={t.direction} />
                      <ModeBadge mode={t.mode} />
                      <GradeBadge grade={t.ict.setupGrade} />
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
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {sessionMap.get(t.session)} • {strategyMap.get(t.strategyId) ?? '—'}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.73rem' }}>
                    <span className="mono text-muted">{t.date}</span>
                    <ReviewStatusBadge reviewed={t.reviewStatus === 'reviewed'} />
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
