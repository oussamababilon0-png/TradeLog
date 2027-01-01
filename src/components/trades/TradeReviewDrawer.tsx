import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  ImagePlus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttachmentTag,
  BiasDirection,
  MarketDefinition,
  SessionId,
  SetupGrade,
  StrategyDefinition,
  Trade,
  TradeAttachment,
  TradeDirection,
  TradeMode,
  TradeOutcome,
} from '../../types/trade';
import {
  ATTACHMENT_TAG_LABELS,
  DEFAULT_ICT_CHECKLIST,
  EMOTION_OPTIONS,
  ICT_CONFIRMATIONS,
  ICT_KILLZONES,
  ICT_LIQUIDITY_OPTIONS,
  ICT_PD_ARRAYS,
  MISTAKE_OPTIONS,
  TRADING_SESSIONS,
} from '../../data/constants';
import { createId, formatFileSize } from '../../utils/format';
import { GradeBadge, ModeBadge } from '../common/Badges';

interface TradeReviewDrawerProps {
  trade: Trade;
  markets: MarketDefinition[];
  strategies: StrategyDefinition[];
  onClose: () => void;
  onUpdate: (updated: Trade) => void;
  onDelete: (tradeId: string) => void;
  onLoadAttachments: (tradeId: string) => Promise<TradeAttachment[]>;
  onSaveAttachment: (attachment: TradeAttachment) => Promise<void>;
  onDeleteAttachment: (tradeId: string, attachmentId: string) => Promise<void>;
  onNotify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export function TradeReviewDrawer({
  trade,
  markets,
  strategies,
  onClose,
  onUpdate,
  onDelete,
  onLoadAttachments,
  onSaveAttachment,
  onDeleteAttachment,
  onNotify,
}: TradeReviewDrawerProps) {
  const [draft, setDraft] = useState<Trade>(trade);
  const [attachments, setAttachments] = useState<TradeAttachment[]>([]);
  const [uploadTag, setUploadTag] = useState<AttachmentTag>('before');
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<TradeAttachment | null>(null);
  const [activeTab, setActiveTab] = useState<'ict' | 'media' | 'errors'>('ict');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Only reset unsaved draft edits when switching to a DIFFERENT trade (prevents losing notes on image upload!)
  useEffect(() => {
    setDraft(trade);
    setConfirmDelete(false);
    let cancelled = false;
    onLoadAttachments(trade.id)
      .then((list) => {
        if (!cancelled) setAttachments(list);
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify?.(
            err instanceof Error ? err.message : 'تعذر تحميل الصور المرفقة لهذه الصفقة.',
            'error'
          );
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade.id]);

  // Allow Ctrl+V screenshot paste anywhere while drawer is open!
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            await processImageFile(file);
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify?.('يرجى اختيار ملف صورة صالح (PNG / JPG / WebP / GIF).', 'error');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة ملف الصورة.'));
        reader.readAsDataURL(file);
      });

      const attachment: TradeAttachment = {
        id: createId('img'),
        tradeId: draft.id,
        name: file.name || `chart-${Date.now()}.png`,
        tag: uploadTag,
        mimeType: file.type,
        size: file.size,
        createdAt: new Date().toISOString(),
        dataUrl,
      };

      await onSaveAttachment(attachment);
      setAttachments((prev) => [...prev, attachment]);
      setDraft((prev) => ({
        ...prev,
        attachmentIds: prev.attachmentIds.includes(attachment.id)
          ? prev.attachmentIds
          : [...prev.attachmentIds, attachment.id],
      }));
    } catch (err) {
      onNotify?.(
        err instanceof Error ? `فشل حفظ الصورة المرفقة: ${err.message}` : 'فشل حفظ الصورة المرفقة.',
        'error'
      );
    }
  };

  const handleRemoveAttachment = async (attId: string) => {
    try {
      await onDeleteAttachment(draft.id, attId);
      setAttachments((prev) => prev.filter((a) => a.id !== attId));
      setDraft((prev) => ({
        ...prev,
        attachmentIds: prev.attachmentIds.filter((id) => id !== attId),
      }));
    } catch (err) {
      onNotify?.(
        err instanceof Error ? `فشل حذف الصورة: ${err.message}` : 'فشل حذف الصورة.',
        'error'
      );
    }
  };

  const toggleIctArray = (
    field: 'liquiditySweep' | 'pdArrays' | 'confirmations',
    value: string
  ) => {
    setDraft((prev) => {
      const current = prev.ict[field] ?? [];
      const next = current.includes(value)
        ? current.filter((x) => x !== value)
        : [...current, value];
      return {
        ...prev,
        ict: { ...prev.ict, [field]: next },
      };
    });
  };

  const toggleMistake = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      mistakes: prev.mistakes.includes(id)
        ? prev.mistakes.filter((x) => x !== id)
        : [...prev.mistakes, id],
    }));
  };

  const checklistItems =
    draft.ict.checklist && draft.ict.checklist.length > 0
      ? draft.ict.checklist
      : DEFAULT_ICT_CHECKLIST;

  const toggleChecklist = (id: string) => {
    setDraft((prev) => {
      const list =
        prev.ict.checklist && prev.ict.checklist.length > 0
          ? prev.ict.checklist
          : DEFAULT_ICT_CHECKLIST;
      return {
        ...prev,
        ict: {
          ...prev.ict,
          checklist: list.map((item) =>
            item.id === id ? { ...item, checked: !item.checked } : item
          ),
        },
      };
    });
  };

  const checkedCount = checklistItems.filter((i) => i.checked).length;
  const checklistPct = Math.round((checkedCount / checklistItems.length) * 100);

  const handleSave = (markReviewed = false) => {
    onUpdate({
      ...draft,
      reviewStatus: markReviewed ? 'reviewed' : draft.reviewStatus,
    });
    if (markReviewed) onClose();
  };

  const marketLabel = markets.find((m) => m.id === draft.marketId)?.label ?? draft.marketId;

  return (
    <>
      <div className="drawer-overlay" onClick={onClose} role="dialog" aria-modal="true">
        <div className="drawer drawer-wide" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-header">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="mono" style={{ fontSize: '1.14rem', fontWeight: 700 }}>
                  {marketLabel}
                </h2>
                <ModeBadge mode={draft.mode} />
                <GradeBadge grade={draft.ict.setupGrade} />
                <span className="mono text-muted" style={{ fontSize: '0.78rem' }}>
                  {draft.date}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                مراجعة شاملة بمنهجية ICT / SMC • Checklist:{' '}
                <strong className="mono text-win">{checklistPct}%</strong> • صور مرفقة:{' '}
                <strong className="mono">{attachments.length}</strong>
              </div>
            </div>

            <button type="button" className="btn-icon" onClick={onClose} aria-label="إغلاق">
              <X size={19} />
            </button>
          </div>

          <div className="drawer-body">
            {/* Core editable summary row */}
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">الوضع</label>
                <select
                  className="select"
                  value={draft.mode}
                  onChange={(e) => setDraft({ ...draft, mode: e.target.value as TradeMode })}
                >
                  <option value="live">تداول حقيقي</option>
                  <option value="backtest">باك تست</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label">الاتجاه / النتيجة</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="select"
                    value={draft.direction}
                    onChange={(e) =>
                      setDraft({ ...draft, direction: e.target.value as TradeDirection })
                    }
                  >
                    <option value="long">شراء</option>
                    <option value="short">بيع</option>
                  </select>
                  <select
                    className="select"
                    value={draft.outcome}
                    onChange={(e) =>
                      setDraft({ ...draft, outcome: e.target.value as TradeOutcome })
                    }
                  >
                    <option value="win">رابحة</option>
                    <option value="loss">خاسرة</option>
                    <option value="breakeven">تعادل</option>
                    <option value="pending">دراسة</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="field-label">النتيجة ($ / R)</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    step="any"
                    className="input mono"
                    placeholder="$"
                    value={draft.pnl ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pnl: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                  <input
                    type="number"
                    step="any"
                    className="input mono"
                    placeholder="R"
                    value={draft.rMultiple ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rMultiple: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label className="field-label">الجلسة</label>
                <select
                  className="select"
                  value={draft.session}
                  onChange={(e) => setDraft({ ...draft, session: e.target.value as SessionId })}
                >
                  {TRADING_SESSIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">الاستراتيجية</label>
                <select
                  className="select"
                  value={draft.strategyId}
                  onChange={(e) => setDraft({ ...draft, strategyId: e.target.value })}
                >
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">تقييم الـ Setup</label>
                <select
                  className="select"
                  value={draft.ict.setupGrade ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      ict: {
                        ...draft.ict,
                        setupGrade: (e.target.value || undefined) as SetupGrade | undefined,
                      },
                    })
                  }
                >
                  <option value="">غير محدد</option>
                  <option value="A+">A+ (مثالي)</option>
                  <option value="A">A (ممتاز)</option>
                  <option value="B">B (مقبول)</option>
                  <option value="C">C (ضعيف)</option>
                </select>
              </div>
            </div>

            {/* Review Workspace Tabs */}
            <div className="segmented" style={{ width: '100%' }}>
              <button
                type="button"
                className={`seg-btn ${activeTab === 'ict' ? 'active-blue' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setActiveTab('ict')}
              >
                تحليل ICT / SMC
              </button>
              <button
                type="button"
                className={`seg-btn ${activeTab === 'media' ? 'active-blue' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setActiveTab('media')}
              >
                الصور والشارتات ({attachments.length})
              </button>
              <button
                type="button"
                className={`seg-btn ${activeTab === 'errors' ? 'active-blue' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setActiveTab('errors')}
              >
                الأخطاء والدروس ({draft.mistakes.length})
              </button>
            </div>

            {activeTab === 'ict' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                <div className="form-grid-3">
                  <div className="field">
                    <label className="field-label">اتجاه الإطار الأكبر (HTF Bias)</label>
                    <select
                      className="select"
                      value={draft.ict.htfBias ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: {
                            ...draft.ict,
                            htfBias: (e.target.value || undefined) as BiasDirection | undefined,
                          },
                        })
                      }
                    >
                      <option value="">غير محدد</option>
                      <option value="bullish">صاعد (Bullish)</option>
                      <option value="bearish">هابط (Bearish)</option>
                      <option value="neutral">عرضي / محايد</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">اتجاه إطار الدخول (LTF)</label>
                    <select
                      className="select"
                      value={draft.ict.ltfBias ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: {
                            ...draft.ict,
                            ltfBias: (e.target.value || undefined) as BiasDirection | undefined,
                          },
                        })
                      }
                    >
                      <option value="">غير محدد</option>
                      <option value="bullish">صاعد (Bullish)</option>
                      <option value="bearish">هابط (Bearish)</option>
                      <option value="neutral">عرضي / محايد</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">Killzone / التوقيت</label>
                    <select
                      className="select"
                      value={draft.ict.killzone ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: { ...draft.ict, killzone: e.target.value },
                        })
                      }
                    >
                      <option value="">غير محدد</option>
                      {ICT_KILLZONES.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">السيولة المسحوبة (Liquidity Sweep)</span>
                  <div className="chip-group">
                    {ICT_LIQUIDITY_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${
                          (draft.ict.liquiditySweep ?? []).includes(opt) ? 'selected' : ''
                        }`}
                        onClick={() => toggleIctArray('liquiditySweep', opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">مناطق PD Array المستخدمة</span>
                  <div className="chip-group">
                    {ICT_PD_ARRAYS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${
                          (draft.ict.pdArrays ?? []).includes(opt) ? 'selected' : ''
                        }`}
                        onClick={() => toggleIctArray('pdArrays', opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">التأكيدات (Confirmations)</span>
                  <div className="chip-group">
                    {ICT_CONFIRMATIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${
                          (draft.ict.confirmations ?? []).includes(opt) ? 'selected-win' : ''
                        }`}
                        onClick={() => toggleIctArray('confirmations', opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label">ملاحظة SMT Divergence</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="مثال: NQ صنع قاعاً أدنى بينما ES لم يكسر..."
                      value={draft.ict.smtNote ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: {
                            ...draft.ict,
                            smtDivergence: Boolean(e.target.value.trim()),
                            smtNote: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">ملخص الصفقة</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="وصف مختصر يظهر في السجل..."
                      value={draft.summary ?? ''}
                      onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="section-label">
                    <span>قائمة التحقق (ICT Execution Checklist)</span>
                    <span className="mono text-win">
                      {checkedCount}/{checklistItems.length} ({checklistPct}%)
                    </span>
                  </div>
                  <div className="pf-bar" style={{ height: 6 }}>
                    <div className="pf-bar-win" style={{ width: `${checklistPct}%` }} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {checklistItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`checklist-item ${item.checked ? 'checked' : ''}`}
                        onClick={() => toggleChecklist(item.id)}
                      >
                        <span className="checklist-box">
                          {item.checked ? <Check size={12} strokeWidth={3} /> : null}
                        </span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'media' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="toolbar">
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    وسم الصورة الجديدة:
                  </span>
                  <div className="chip-group">
                    {(Object.keys(ATTACHMENT_TAG_LABELS) as AttachmentTag[]).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className={`chip ${uploadTag === tag ? 'selected' : ''}`}
                        onClick={() => setUploadTag(tag)}
                      >
                        {ATTACHMENT_TAG_LABELS[tag]}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={`dropzone ${isDragging ? 'dragging' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const files = Array.from(e.dataTransfer.files);
                    for (const f of files) {
                      await processImageFile(f);
                    }
                  }}
                >
                  <ImagePlus size={26} className="text-primary-accent" />
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                    انقر لرفع لقطة شاشة أو اسحبها هنا
                  </div>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: '0.76rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <ClipboardPaste size={13} />
                    <span>يدعم اللصق المباشر من الحافظة عبر Ctrl + V • تُحفظ محلياً في IndexedDB</span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={async (e) => {
                      const files = Array.from(e.target.files ?? []);
                      for (const f of files) {
                        await processImageFile(f);
                      }
                      e.target.value = '';
                    }}
                  />
                </div>

                {attachments.length === 0 ? (
                  <div className="text-muted" style={{ textAlign: 'center', fontSize: '0.82rem', padding: 14 }}>
                    لا توجد صور مرفقة لهذه الصفقة بعد. أرفق شارت HTF و LTF لتسهيل المراجعة لاحقاً.
                  </div>
                ) : (
                  <div className="attachment-grid">
                    {attachments.map((att) => (
                      <div key={att.id} className="attachment-card">
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="attachment-thumb"
                          onClick={() => setLightboxImg(att)}
                        />
                        <div className="attachment-meta">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <span className="badge badge-info" style={{ fontSize: '0.66rem' }}>
                              {ATTACHMENT_TAG_LABELS[att.tag]}
                            </span>
                            <button
                              type="button"
                              className="btn-icon"
                              style={{ width: 24, height: 24 }}
                              onClick={() => handleRemoveAttachment(att.id)}
                              aria-label="حذف الصورة"
                            >
                              <Trash2 size={13} className="text-loss" />
                            </button>
                          </div>
                          <div
                            className="text-muted"
                            style={{
                              fontSize: '0.7rem',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {att.name} ({formatFileSize(att.size)})
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === 'errors' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                <div className="field">
                  <span className="field-label">الأخطاء المرصودة في هذه الصفقة</span>
                  <div className="chip-group">
                    {MISTAKE_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`chip ${draft.mistakes.includes(m.id) ? 'selected-loss' : ''}`}
                        onClick={() => toggleMistake(m.id)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label">الحالة النفسية قبل الدخول</label>
                    <select
                      className="select"
                      value={draft.ict.emotionBefore ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: { ...draft.ict, emotionBefore: e.target.value },
                        })
                      }
                    >
                      <option value="">غير محدد</option>
                      {EMOTION_OPTIONS.map((em) => (
                        <option key={em} value={em}>
                          {em}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="field-label">الحالة النفسية بعد الإغلاق</label>
                    <select
                      className="select"
                      value={draft.ict.emotionAfter ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ict: { ...draft.ict, emotionAfter: e.target.value },
                        })
                      }
                    >
                      <option value="">غير محدد</option>
                      {EMOTION_OPTIONS.map((em) => (
                        <option key={em} value={em}>
                          {em}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label">الدرس المستفاد والمراجعة النهائية</label>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 115 }}
                    placeholder="ما الذي فعلته بشكل صحيح؟ وما الذي يجب تجنبه أو تحسينه في المرة القادمة؟"
                    value={draft.ict.lessonLearned ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        ict: { ...draft.ict, lessonLearned: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="drawer-footer">
            <div>
              {!confirmDelete ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} />
                  حذف
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      onDelete(draft.id);
                      onClose();
                    }}
                  >
                    تأكيد الحذف
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmDelete(false)}
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleSave(false)}>
                <Save size={14} />
                حفظ التغييرات
              </button>
              <button
                id="complete-review-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleSave(true)}
              >
                <CheckCircle2 size={14} />
                {draft.reviewStatus === 'reviewed' ? 'تحديث المراجعة' : 'إتمام المراجعة'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {lightboxImg ? (
        <div className="lightbox" onClick={() => setLightboxImg(null)}>
          <img src={lightboxImg.dataUrl} alt={lightboxImg.name} onClick={(e) => e.stopPropagation()} />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span className="badge badge-info">{ATTACHMENT_TAG_LABELS[lightboxImg.tag]}</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              {lightboxImg.name}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setLightboxImg(null)}
            >
              إغلاق
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
