import { ArrowDownRight, ArrowUpRight, CheckCircle2, Clock, FlaskConical, Radio } from 'lucide-react';
import type { SetupGrade, TradeDirection, TradeMode, TradeOutcome } from '../../types/trade';

export function ModeBadge({ mode }: { mode: TradeMode }) {
  if (mode === 'live') {
    return (
      <span className="badge badge-primary" title="تداول حقيقي يدوي">
        <Radio size={11} />
        حقيقي
      </span>
    );
  }
  return (
    <span className="badge badge-info" title="صفقة باك تست">
      <FlaskConical size={11} />
      باك تست
    </span>
  );
}

export function OutcomeBadge({ outcome }: { outcome: TradeOutcome }) {
  switch (outcome) {
    case 'win':
      return <span className="badge badge-win">رابحة</span>;
    case 'loss':
      return <span className="badge badge-loss">خاسرة</span>;
    case 'breakeven':
      return <span className="badge badge-warn">تعادل</span>;
    default:
      return <span className="badge">قيد الدراسة</span>;
  }
}

export function DirectionBadge({ direction }: { direction: TradeDirection }) {
  if (direction === 'long') {
    return (
      <span className="badge badge-win" style={{ padding: '2px 7px' }}>
        <ArrowUpRight size={12} />
        شراء
      </span>
    );
  }
  return (
    <span className="badge badge-loss" style={{ padding: '2px 7px' }}>
      <ArrowDownRight size={12} />
      بيع
    </span>
  );
}

export function ReviewStatusBadge({ reviewed }: { reviewed: boolean }) {
  if (reviewed) {
    return (
      <span className="badge badge-win" title="تمت المراجعة بمنهجية ICT/SMC">
        <CheckCircle2 size={11} />
        تمت
      </span>
    );
  }
  return (
    <span className="badge badge-warn" title="بانتظار المراجعة">
      <Clock size={11} />
      تحتاج مراجعة
    </span>
  );
}

export function GradeBadge({ grade }: { grade?: SetupGrade }) {
  if (!grade) return <span className="text-muted" style={{ fontSize: '0.75rem' }}>—</span>;
  const cls =
    grade === 'A+'
      ? 'grade-aplus'
      : grade === 'A'
        ? 'grade-a'
        : grade === 'B'
          ? 'grade-b'
          : 'grade-c';
  return <span className={`badge-grade ${cls}`}>{grade}</span>;
}
