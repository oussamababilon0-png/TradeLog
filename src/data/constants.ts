import type {
  AccountSettings,
  AttachmentTag,
  IctChecklistItem,
  MarketDefinition,
  SessionDefinition,
  StrategyDefinition,
} from '../types/trade';

export const DEFAULT_MARKETS: MarketDefinition[] = [
  {
    id: 'US100',
    symbol: 'US100',
    label: 'Nasdaq CFD / US100',
    shortLabel: 'US100',
    category: 'index_cfd',
    categoryLabel: 'مؤشر CFD',
    precision: 2,
    isDefault: true,
  },
  {
    id: 'XAUUSD',
    symbol: 'XAUUSD',
    label: 'XAUUSD — الذهب',
    shortLabel: 'XAUUSD',
    category: 'metal',
    categoryLabel: 'معادن',
    precision: 2,
    isDefault: true,
  },
  {
    id: 'SP500',
    symbol: 'SP500',
    label: 'SP500 / US500',
    shortLabel: 'SP500',
    category: 'index_cfd',
    categoryLabel: 'مؤشر CFD',
    precision: 2,
    isDefault: true,
  },
  {
    id: 'EURUSD',
    symbol: 'EURUSD',
    label: 'EURUSD',
    shortLabel: 'EURUSD',
    category: 'forex',
    categoryLabel: 'فوركس',
    precision: 5,
    isDefault: true,
  },
  {
    id: 'GBPUSD',
    symbol: 'GBPUSD',
    label: 'GBPUSD',
    shortLabel: 'GBPUSD',
    category: 'forex',
    categoryLabel: 'فوركس',
    precision: 5,
    isDefault: true,
  },
  {
    id: 'NQ',
    symbol: 'NQ',
    label: 'NQ Futures',
    shortLabel: 'NQ Futures',
    category: 'index_futures',
    categoryLabel: 'عقود آجلة',
    precision: 2,
    isDefault: true,
  },
];

export const TRADING_SESSIONS: SessionDefinition[] = [
  { id: 'asia', name: 'آسيا', enName: 'Asian', windowLabel: '00:00 – 06:00' },
  { id: 'london', name: 'لندن', enName: 'London', windowLabel: '07:00 – 11:00' },
  { id: 'ny_am', name: 'نيويورك صباحاً', enName: 'NY AM', windowLabel: '13:30 – 16:00' },
  { id: 'ny_pm', name: 'نيويورك مساءً', enName: 'NY PM', windowLabel: '18:00 – 21:00' },
  { id: 'off_session', name: 'خارج الجلسات', enName: 'Off-Session', windowLabel: 'أوقات أخرى' },
];

export const DEFAULT_STRATEGIES: StrategyDefinition[] = [
  {
    id: 'silver-bullet',
    name: 'ICT Silver Bullet',
    description: 'دخول FVG بعد سحب سيولة داخل نافذة السيلفر بوليت',
    color: '#3b82f6',
  },
  {
    id: 'liq-sweep-mss',
    name: 'Liquidity Sweep + MSS',
    description: 'سحب سيولة واضحة متبوع بكسر هيكل وإزاحة',
    color: '#10b981',
  },
  {
    id: 'unicorn',
    name: 'Unicorn Setup',
    description: 'تداخل Breaker Block مع Fair Value Gap',
    color: '#06b6d4',
  },
  {
    id: 'fvg-cont',
    name: 'FVG Continuation',
    description: 'استمرار مع الاتجاه اليومي من فجوة سعرية',
    color: '#f59e0b',
  },
  {
    id: 'turtle-soup',
    name: 'Turtle Soup',
    description: 'انعكاس فوري بعد كسر كاذب لقمة أو قاع مهم',
    color: '#ec4899',
  },
  {
    id: 'ote-pullback',
    name: 'OTE Pullback',
    description: 'دخول ارتدادي عند مستويات 62%–79% فيبوناتشي',
    color: '#84cc16',
  },
];

export const ICT_KILLZONES: string[] = [
  'Asian Range',
  'London Open KZ',
  'NY AM KZ',
  'NY Silver Bullet (10–11)',
  'NY Lunch',
  'NY PM Silver Bullet (14–15)',
  'NY PM KZ',
  'خارج الكيل زون',
];

export const ICT_LIQUIDITY_OPTIONS: string[] = [
  'BSL (Buy-Side)',
  'SSL (Sell-Side)',
  'EQH / EQL',
  'PDH / PDL',
  'PWH / PWL',
  'Asia High / Low',
  'London High / Low',
  'Internal Liquidity',
  'Opening Range Gap',
];

export const ICT_PD_ARRAYS: string[] = [
  'FVG',
  'IFVG',
  'Order Block',
  'Breaker Block',
  'Mitigation Block',
  'BPR',
  'OTE',
  'Rejection Block',
  'NWOG / NDOG',
];

export const ICT_CONFIRMATIONS: string[] = [
  'MSS',
  'CHoCH',
  'CISD',
  'Displacement',
  'SMT Divergence',
  'Volume Imbalance',
  'Candle Closure',
];

export const MISTAKE_OPTIONS: { id: string; label: string }[] = [
  { id: 'fomo', label: 'FOMO / مطاردة السعر' },
  { id: 'early_entry', label: 'دخول مبكر قبل التأكيد' },
  { id: 'moved_sl', label: 'تحريك وقف الخسارة' },
  { id: 'ignored_htf', label: 'تجاهل اتجاه الإطار الأكبر (HTF)' },
  { id: 'no_liquidity', label: 'دخول بدون سحب سيولة واضح' },
  { id: 'overtrading', label: 'إفراط في التداول' },
  { id: 'revenge', label: 'تداول انتقامي' },
  { id: 'poor_risk', label: 'سوء إدارة المخاطر / حجم عقد خاطئ' },
  { id: 'early_exit', label: 'إغلاق مبكر خوفاً من الانعكاس' },
  { id: 'news_violation', label: 'التداول وقت أخبار عالية التأثير' },
  { id: 'counter_trend', label: 'عكس الاتجاه بدون نموذج مكتمل' },
  { id: 'outside_kz', label: 'التداول خارج الجلسة/الكيل زون' },
];

export const EMOTION_OPTIONS: string[] = [
  'هادئ ومنضبط',
  'واثق',
  'متردد',
  'مستعجل / متوتر',
  'خائف من تفويت الفرصة',
  'محبط بعد خسارة',
  'مفرط في الثقة',
];

export const TIMEFRAME_OPTIONS: string[] = ['1m', '3m', '5m', '15m', '1H', '4H', 'D'];

export const ATTACHMENT_TAG_LABELS: Record<AttachmentTag, string> = {
  htf: 'إطار كبير (HTF)',
  ltf: 'إطار دخول (LTF)',
  before: 'قبل الدخول',
  after: 'بعد الإغلاق',
  markup: 'تحليل وملاحظات',
};

export const DEFAULT_ICT_CHECKLIST: IctChecklistItem[] = [
  { id: 'htf_dol', label: 'تحديد Draw on Liquidity واضح على الإطار الأكبر', checked: false },
  { id: 'kz_time', label: 'الصفقة داخل Session / Killzone معتمدة', checked: false },
  { id: 'liq_sweep', label: 'حدوث سحب سيولة (BSL/SSL) فعلي قبل الدخول', checked: false },
  { id: 'disp_mss', label: 'تأكيد إزاحة (Displacement) وكسر هيكل (MSS/CISD)', checked: false },
  { id: 'pd_array', label: 'الدخول من PD Array واضح (FVG / OB / Breaker)', checked: false },
  { id: 'risk_rule', label: 'الالتزام بالمخاطرة ووقف الخسارة دون تعديل', checked: false },
];

export const DEFAULT_SETTINGS: AccountSettings = {
  accountName: 'الحساب الرئيسي — TradeLog',
  startingBalance: 25000,
  currency: 'USD',
  defaultRiskPercent: 1,
  defaultMarketId: 'US100',
  defaultMode: 'live',
  displayMetric: 'pnl',
  showWeekendsInCalendar: true,
};

export const WEEKDAY_NAMES_AR: Record<number, { label: string; short: string }> = {
  0: { label: 'الأحد', short: 'أحد' },
  1: { label: 'الإثنين', short: 'إثنين' },
  2: { label: 'الثلاثاء', short: 'ثلاثاء' },
  3: { label: 'الأربعاء', short: 'أربعاء' },
  4: { label: 'الخميس', short: 'خميس' },
  5: { label: 'الجمعة', short: 'جمعة' },
  6: { label: 'السبت', short: 'سبت' },
};

export const MONTH_NAMES_AR: string[] = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];
