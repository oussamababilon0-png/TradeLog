import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DailyAggregate } from '../../services/analytics';
import { MONTH_NAMES_AR } from '../../data/constants';
import { formatCurrency, formatR, toISODate } from '../../utils/format';

interface CalendarViewProps {
  dailyMap: Record<string, DailyAggregate>;
  currency: 'USD' | 'EUR';
  displayMetric: 'pnl' | 'r';
  showWeekends?: boolean;
  compact?: boolean;
  onSelectDate: (dateStr: string) => void;
  initialYear?: number;
  initialMonth?: number;
}

const WEEKDAYS_FULL = ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
const WEEKDAYS_SHORT = ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'];

function buildMonthWeeks(year: number, month: number, includeWeekends: boolean) {
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);

  // Monday-first grid offset
  const startDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const offset = startDay === 0 ? 6 : startDay - 1;
  const cursor = new Date(year, month, 1 - offset);

  const weeks: { days: Date[]; weekIndex: number }[] = [];
  let idx = 1;
  while (cursor <= lastOfMonth || weeks.length < 5) {
    const weekDays: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(cursor);
      if (includeWeekends || (i < 5)) {
        weekDays.push(d);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    const hasCurrentMonthDay = weekDays.some((d) => d.getMonth() === month);
    if (hasCurrentMonthDay || weeks.length < 4) {
      weeks.push({ days: weekDays, weekIndex: idx++ });
    }
    if (cursor > lastOfMonth && cursor.getDay() === 1) break;
  }
  return weeks;
}

export function CalendarView({
  dailyMap,
  currency,
  displayMetric,
  showWeekends = true,
  compact = false,
  onSelectDate,
  initialYear = 2026,
  initialMonth = 11, // December (0-indexed)
}: CalendarViewProps) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const todayStr = '2026-12-23';

  const includeWeekends = compact ? true : showWeekends;
  const weeks = useMemo(
    () => buildMonthWeeks(year, month, includeWeekends),
    [year, month, includeWeekends]
  );

  const monthStats = useMemo(() => {
    let netPnl = 0;
    let netR = 0;
    let winDays = 0;
    let lossDays = 0;
    let tradeCount = 0;
    let tradingDays = 0;

    for (const [dateStr, agg] of Object.entries(dailyMap)) {
      const [y, m] = dateStr.split('-').map(Number);
      if (y === year && m === month + 1) {
        netPnl += agg.netPnl;
        netR += agg.netR;
        tradeCount += agg.tradeCount;
        tradingDays += 1;
        if (agg.netPnl > 0) winDays += 1;
        else if (agg.netPnl < 0) lossDays += 1;
      }
    }
    return { netPnl, netR, winDays, lossDays, tradeCount, tradingDays };
  }, [dailyMap, year, month]);

  const goPrev = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const dowHeaders = compact
    ? WEEKDAYS_SHORT
    : includeWeekends
      ? WEEKDAYS_FULL
      : WEEKDAYS_FULL.slice(0, 5);

  return (
    <section className={`card ${compact ? 'card-compact' : ''}`} aria-label="التقويم الشهري للصفقات">
      <div className="card-header">
        <div className="card-title-group">
          <h2 className="card-title">
            <CalendarDays size={17} className="text-primary-accent" />
            <span>
              {MONTH_NAMES_AR[month]} <span className="mono">{year}</span>
            </span>
          </h2>
          {!compact ? (
            <p className="card-subtitle">
              انقر على أي يوم لفتح تفاصيل الصفقات، ملاحظات اليوم، أو تسجيل صفقة جديدة
            </p>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            className={`badge ${
              monthStats.netPnl > 0
                ? 'badge-win'
                : monthStats.netPnl < 0
                  ? 'badge-loss'
                  : ''
            } mono`}
          >
            {displayMetric === 'r'
              ? formatR(monthStats.netR)
              : formatCurrency(monthStats.netPnl, currency, { signed: true })}
          </span>
          {!compact ? (
            <span className="badge">
              <span className="text-win mono">{monthStats.winDays} رابح</span>
              <span>•</span>
              <span className="text-loss mono">{monthStats.lossDays} خاسر</span>
            </span>
          ) : null}

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="btn-icon"
              aria-label="الشهر السابق"
              onClick={goPrev}
            >
              <ChevronRight size={17} />
            </button>
            <button
              type="button"
              className="btn-icon"
              aria-label="الشهر التالي"
              onClick={goNext}
            >
              <ChevronLeft size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="calendar-scroll">
        <div className={`calendar-min-width ${compact ? 'compact' : ''}`}>
          <div
            className={`calendar-header-row ${compact ? 'compact' : !includeWeekends ? 'no-weekends' : ''}`}
          >
            {dowHeaders.map((name) => (
              <div key={name} className="calendar-dow">
                {name}
              </div>
            ))}
            {!compact ? <div className="calendar-dow">ملخص الأسبوع</div> : null}
          </div>

          {weeks.map((week) => {
            let weekPnl = 0;
            let weekR = 0;
            let weekTrades = 0;
            let weekActiveDays = 0;

            for (const d of week.days) {
              const iso = toISODate(d);
              const agg = dailyMap[iso];
              if (agg && d.getMonth() === month) {
                weekPnl += agg.netPnl;
                weekR += agg.netR;
                weekTrades += agg.tradeCount;
                weekActiveDays += 1;
              }
            }

            return (
              <div
                key={week.weekIndex}
                className={`calendar-week-row ${compact ? 'compact' : !includeWeekends ? 'no-weekends' : ''}`}
              >
                {week.days.map((d) => {
                  const iso = toISODate(d);
                  const isCurrentMonth = d.getMonth() === month;
                  const agg = dailyMap[iso];
                  const isToday = iso === todayStr;

                  let stateCls = '';
                  if (agg) {
                    if (agg.wins + agg.losses + agg.breakevens === 0 && agg.pending > 0) {
                      stateCls = 'cal-pending';
                    } else if (agg.netPnl > 0) {
                      stateCls = 'cal-win';
                    } else if (agg.netPnl < 0) {
                      stateCls = 'cal-loss';
                    } else {
                      stateCls = 'cal-be';
                    }
                  }

                  return (
                    <button
                      key={iso}
                      type="button"
                      className={`cal-cell ${compact ? 'compact' : ''} ${stateCls} ${
                        !isCurrentMonth ? 'cal-outside' : ''
                      } ${isToday ? 'cal-today' : ''}`}
                      onClick={() => onSelectDate(iso)}
                      aria-label={`تفاصيل يوم ${iso}`}
                    >
                      <div className="cal-cell-top">
                        <span className="cal-day-num">{d.getDate()}</span>
                        {agg && agg.pendingReviewCount > 0 ? (
                          <span
                            className="cal-review-dot"
                            title={`${agg.pendingReviewCount} صفقات تحتاج مراجعة`}
                          />
                        ) : null}
                      </div>

                      {agg ? (
                        <div>
                          <div
                            className={`cal-pnl ${
                              agg.wins + agg.losses + agg.breakevens === 0
                                ? 'text-primary-accent'
                                : agg.netPnl > 0
                                  ? 'text-win'
                                  : agg.netPnl < 0
                                    ? 'text-loss'
                                    : 'text-warn'
                            }`}
                          >
                            {agg.wins + agg.losses + agg.breakevens === 0
                              ? compact
                                ? 'دراسة'
                                : `${agg.pending} دراسة`
                              : displayMetric === 'r'
                                ? formatR(agg.netR)
                                : formatCurrency(agg.netPnl, currency, {
                                    signed: true,
                                    compact,
                                  })}
                          </div>
                          {!compact ? (
                            <div className="cal-meta">
                              <span>
                                {agg.tradeCount === 1
                                  ? 'صفقة واحدة'
                                  : agg.tradeCount === 2
                                    ? 'صفقتان'
                                    : `${agg.tradeCount} صفقات`}
                              </span>
                              <span className="mono">{formatR(agg.netR)}</span>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div style={{ height: compact ? 8 : 16 }} />
                      )}
                    </button>
                  );
                })}

                {!compact ? (
                  <div
                    className={`cal-week-summary ${
                      weekActiveDays === 0 ? '' : weekPnl > 0 ? 'win' : weekPnl < 0 ? 'loss' : ''
                    }`}
                  >
                    <span className="cal-week-label">الأسبوع {week.weekIndex}</span>
                    <span
                      className={`cal-week-pnl ${
                        weekActiveDays === 0
                          ? 'text-muted'
                          : weekPnl > 0
                            ? 'text-win'
                            : weekPnl < 0
                              ? 'text-loss'
                              : ''
                      }`}
                    >
                      {weekActiveDays === 0
                        ? '—'
                        : displayMetric === 'r'
                          ? formatR(weekR)
                          : formatCurrency(weekPnl, currency, { signed: true })}
                    </span>
                    <span className="cal-week-days">
                      {weekActiveDays > 0
                        ? `${weekActiveDays === 1 ? 'يوم واحد' : weekActiveDays === 2 ? 'يومان' : `${weekActiveDays} أيام`} • ${weekTrades === 1 ? 'صفقة' : weekTrades === 2 ? 'صفقتان' : `${weekTrades} صفقات`}`
                        : 'بدون تداول'}
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
