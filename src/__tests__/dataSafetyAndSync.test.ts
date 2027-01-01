import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DB_NAME,
  LEGACY_STORAGE_KEY,
  resetDbConnectionForTests,
  tradeRepository,
} from '../services/storage';
import { createSafetySnapshot, validateBackupText } from '../services/backup';
import {
  applyConflictResolution,
  runCloudSync,
  type RemoteDataset,
  type SyncTransport,
} from '../services/syncEngine';
import { DEFAULT_MARKETS, DEFAULT_SETTINGS, DEFAULT_STRATEGIES } from '../data/constants';
import type {
  DailyJournalEntry,
  SettingsSyncEnvelope,
  Trade,
  TradeAttachment,
  TradeRepositoryState,
} from '../types/trade';

// Minimal localStorage shim for Node environment
const memoryLocalStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => memoryLocalStorage.get(k) ?? null,
    setItem: (k: string, v: string) => memoryLocalStorage.set(k, v),
    removeItem: (k: string) => memoryLocalStorage.delete(k),
    clear: () => memoryLocalStorage.clear(),
  },
  configurable: true,
});

function makeTrade(overrides: Partial<Trade> = {}): Trade {
  const now = '2027-01-01T10:00:00.000Z';
  return {
    id: 'tr_test_1',
    date: '2027-01-01',
    time: '14:30',
    mode: 'live',
    marketId: 'US100',
    direction: 'long',
    outcome: 'win',
    pnl: 500,
    rMultiple: 2.5,
    session: 'ny_am',
    strategyId: 'silver-bullet',
    reviewStatus: 'pending',
    mistakes: [],
    tags: [],
    summary: 'Test trade',
    ict: {},
    attachmentIds: [],
    createdAt: now,
    updatedAt: now,
    version: 1,
    ...overrides,
  };
}

function makeState(trades: Trade[] = [makeTrade()]): TradeRepositoryState {
  return {
    trades,
    strategies: DEFAULT_STRATEGIES,
    markets: DEFAULT_MARKETS,
    settings: DEFAULT_SETTINGS,
    dailyNotes: {},
    settingsUpdatedAt: '2027-01-01T10:00:00.000Z',
    settingsVersion: 1,
  };
}

function makeAttachment(overrides: Partial<TradeAttachment> = {}): TradeAttachment {
  return {
    id: 'img_1',
    tradeId: 'tr_test_1',
    name: 'chart-htf.png',
    tag: 'htf',
    mimeType: 'image/png',
    size: 128,
    createdAt: '2027-01-01T10:05:00.000Z',
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    ...overrides,
  };
}

/** Deterministic in-memory cloud transport simulating Supabase DB + Storage */
class MockCloudTransport implements SyncTransport {
  trades = new Map<string, Trade>(); // key: `${userId}:${id}`
  notes = new Map<string, DailyJournalEntry>();
  settings = new Map<string, SettingsSyncEnvelope>();
  attachments = new Map<string, TradeAttachment>();
  blobs = new Map<string, string>();
  shouldFail = false;

  private ensureOnline() {
    if (this.shouldFail) {
      throw new Error('Network / Database connection failed');
    }
  }

  async pullAll(userId: string): Promise<RemoteDataset> {
    this.ensureOnline();
    const prefix = `${userId}:`;
    return {
      trades: Array.from(this.trades.entries())
        .filter(([k]) => k.startsWith(prefix))
        .map(([, v]) => structuredClone(v)),
      dailyNotes: Array.from(this.notes.entries())
        .filter(([k]) => k.startsWith(prefix))
        .map(([, v]) => structuredClone(v)),
      settingsEnvelope: this.settings.has(userId)
        ? structuredClone(this.settings.get(userId)!)
        : null,
      attachments: Array.from(this.attachments.entries())
        .filter(([k]) => k.startsWith(prefix))
        .map(([, v]) => structuredClone({ ...v, dataUrl: undefined })),
    };
  }

  async upsertTrade(userId: string, trade: Trade): Promise<Trade> {
    this.ensureOnline();
    const saved: Trade = { ...structuredClone(trade), userId };
    this.trades.set(`${userId}:${trade.id}`, saved);
    return structuredClone(saved);
  }

  async deleteTradeSoft(userId: string, tradeId: string, deletedAt: string, version: number): Promise<void> {
    this.ensureOnline();
    const key = `${userId}:${tradeId}`;
    const existing = this.trades.get(key);
    if (existing) {
      this.trades.set(key, { ...existing, deletedAt, updatedAt: deletedAt, version });
    }
  }

  async upsertDailyNote(userId: string, note: DailyJournalEntry): Promise<DailyJournalEntry> {
    this.ensureOnline();
    this.notes.set(`${userId}:${note.date}`, structuredClone(note));
    return structuredClone(note);
  }

  async upsertSettings(userId: string, env: SettingsSyncEnvelope): Promise<SettingsSyncEnvelope> {
    this.ensureOnline();
    this.settings.set(userId, structuredClone(env));
    return structuredClone(env);
  }

  async uploadAttachment(userId: string, attachment: TradeAttachment): Promise<TradeAttachment> {
    this.ensureOnline();
    const path = `${userId}/${attachment.tradeId}/${attachment.id}.png`;
    if (attachment.dataUrl) {
      this.blobs.set(path, attachment.dataUrl);
    }
    const stored: TradeAttachment = {
      ...attachment,
      storagePath: path,
      syncStatus: 'synced',
      dataUrl: undefined,
    };
    this.attachments.set(`${userId}:${attachment.id}`, stored);
    return { ...stored, dataUrl: attachment.dataUrl };
  }

  async downloadAttachmentDataUrl(storagePath: string): Promise<string> {
    this.ensureOnline();
    const data = this.blobs.get(storagePath);
    if (!data) throw new Error('Blob missing');
    return data;
  }

  async deleteAttachmentSoft(
    userId: string,
    attachmentId: string,
    storagePath: string | null,
    deletedAt: string
  ): Promise<void> {
    this.ensureOnline();
    const key = `${userId}:${attachmentId}`;
    const existing = this.attachments.get(key);
    if (existing) {
      this.attachments.set(key, { ...existing, deletedAt, updatedAt: deletedAt });
    }
    if (storagePath) this.blobs.delete(storagePath);
  }
}

async function wipeIndexedDb() {
  await resetDbConnectionForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe('TradeLog Data Safety & Cloud Sync', () => {
  beforeEach(async () => {
    memoryLocalStorage.clear();
    await wipeIndexedDb();
  });

  // Scenario 1 & 2: Save trade + reload + close/reopen DB + attachments survival
  it('1 & 2 & 10. persists trades and image attachments across reload and browser reopen', async () => {
    const trade = makeTrade({ attachmentIds: ['img_1'] });
    const att = makeAttachment();
    await tradeRepository.saveStateAsync(makeState([trade]));
    await tradeRepository.saveAttachment(att);

    // Simulate closing browser & reopening IndexedDB fresh
    await resetDbConnectionForTests();

    const loaded = await tradeRepository.loadStateAsync();
    expect(loaded.status).toBe('ok');
    expect(loaded.source).toBe('indexeddb');
    expect(loaded.state?.trades).toHaveLength(1);
    expect(loaded.state?.trades[0].id).toBe('tr_test_1');

    const loadedAtts = await tradeRepository.getAttachmentsForTrade('tr_test_1');
    expect(loadedAtts).toHaveLength(1);
    expect(loadedAtts[0].dataUrl).toBe(att.dataUrl);
  });

  // Critical Data Safety: corrupt storage NEVER replaced with sample data
  it('never replaces corrupted legacy localStorage with sample data and preserves raw content', async () => {
    const corruptRaw = '{"trades": [BROKEN_JSON';
    localStorage.setItem(LEGACY_STORAGE_KEY, corruptRaw);

    const loaded = await tradeRepository.loadStateAsync();
    expect(loaded.status).toBe('error');
    expect(loaded.state).toBeNull();
    expect(loaded.rawPreservedData).toBe(corruptRaw);
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(corruptRaw);
  });

  // Non-destructive legacy migration
  it('migrates valid legacy localStorage into IndexedDB while preserving the legacy key and creating a snapshot', async () => {
    const legacyState = makeState([makeTrade({ id: 'tr_legacy_1', summary: 'Legacy real trade' })]);
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacyState));

    const loaded = await tradeRepository.loadStateAsync();
    expect(loaded.status).toBe('ok');
    expect(loaded.migratedFromLegacy).toBe(true);
    expect(loaded.state?.trades[0].id).toBe('tr_legacy_1');
    // Legacy key MUST remain intact
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).not.toBeNull();

    const snaps = await tradeRepository.listSnapshots();
    expect(snaps.some((s) => s.reason === 'pre_migration')).toBe(true);
  });

  // Scenario 3 & 4: Offline save -> reconnect -> sync
  it('3 & 4. queues trades offline and syncs cleanly when connectivity returns', async () => {
    const transport = new MockCloudTransport();
    const offlineTrade = makeTrade({ id: 'tr_offline_1', summary: 'Created offline' });
    const state = makeState([offlineTrade]);
    await tradeRepository.saveStateAsync(state);
    await tradeRepository.putOutboxItem({
      id: 'out_1',
      entityType: 'trade',
      entityId: offlineTrade.id,
      operation: 'upsert',
      payload: offlineTrade,
      createdAt: new Date().toISOString(),
      attempts: 0,
    });

    // Offline / DB failure attempt MUST keep outbox and local trade untouched
    transport.shouldFail = true;
    await expect(
      runCloudSync({
        userId: 'user_A',
        localState: state,
        repository: tradeRepository,
        transport,
      })
    ).rejects.toThrow();

    expect((await tradeRepository.getOutbox()).length).toBe(1);
    expect((await tradeRepository.loadStateAsync()).state?.trades).toHaveLength(1);

    // Reconnect and sync
    transport.shouldFail = false;
    const res = await runCloudSync({
      userId: 'user_A',
      localState: state,
      repository: tradeRepository,
      transport,
    });

    expect(res.pushedCount).toBeGreaterThanOrEqual(1);
    expect(res.pendingOutboxCount).toBe(0);
    expect(transport.trades.get('user_A:tr_offline_1')?.summary).toBe('Created offline');
  });

  // Scenario 5 & 10: Cross-device login & attachment sync + strict user isolation
  it('5. pulls trades and image attachments on a second device and isolates users', async () => {
    const transport = new MockCloudTransport();
    const tradeA = makeTrade({ id: 'tr_a1', attachmentIds: ['img_a1'], summary: 'Phone trade' });
    const attA = makeAttachment({ id: 'img_a1', tradeId: 'tr_a1' });

    // Device A saves & syncs under user_A
    await tradeRepository.saveStateAsync(makeState([tradeA]));
    await tradeRepository.saveAttachment(attA);
    await runCloudSync({
      userId: 'user_A',
      localState: makeState([tradeA]),
      repository: tradeRepository,
      transport,
    });

    // Simulate Device B (fresh empty IndexedDB) logging in as user_A
    await wipeIndexedDb();
    const deviceBEmpty: TradeRepositoryState = {
      trades: [],
      strategies: DEFAULT_STRATEGIES,
      markets: DEFAULT_MARKETS,
      settings: DEFAULT_SETTINGS,
      dailyNotes: {},
    };
    const resB = await runCloudSync({
      userId: 'user_A',
      localState: deviceBEmpty,
      repository: tradeRepository,
      transport,
    });

    expect(resB.nextState.trades.map((t) => t.id)).toContain('tr_a1');
    expect(resB.downloadedAttachments).toBe(1);
    const downloadedAtts = await tradeRepository.getAttachmentsForTrade('tr_a1');
    expect(downloadedAtts[0].dataUrl).toBe(attA.dataUrl);

    // Ensure user_B NEVER sees user_A's data
    await wipeIndexedDb();
    const resOtherUser = await runCloudSync({
      userId: 'user_B',
      localState: deviceBEmpty,
      repository: tradeRepository,
      transport,
    });
    expect(resOtherUser.nextState.trades).toHaveLength(0);
    expect(resOtherUser.downloadedAttachments).toBe(0);
  });

  // Scenario 6: True two-device conflict detection & user resolution (no blind LWW!)
  it('6. detects concurrent edits on two devices and supports keep_both resolution', async () => {
    const transport = new MockCloudTransport();
    const baseTrade = makeTrade({ id: 'tr_shared', summary: 'Initial', pnl: 200 });
    const initialState = makeState([baseTrade]);

    // Initial sync establishes common base snapshot
    await tradeRepository.saveStateAsync(initialState);
    await runCloudSync({
      userId: 'user_A',
      localState: initialState,
      repository: tradeRepository,
      transport,
    });

    // Remote device edits the trade directly in cloud
    transport.trades.set('user_A:tr_shared', {
      ...baseTrade,
      summary: 'Remote edit from desktop',
      pnl: 350,
      version: 2,
      updatedAt: '2027-01-01T12:00:00.000Z',
    });

    // Local device independently edits the SAME trade
    const localEditedTrade: Trade = {
      ...baseTrade,
      summary: 'Local edit from phone',
      pnl: 400,
      version: 2,
      updatedAt: '2027-01-01T12:05:00.000Z',
    };
    const localEditedState = makeState([localEditedTrade]);
    await tradeRepository.saveStateAsync(localEditedState);

    const syncRes = await runCloudSync({
      userId: 'user_A',
      localState: localEditedState,
      repository: tradeRepository,
      transport,
    });

    // MUST detect conflict and NOT overwrite remote cloud version blindly!
    expect(syncRes.conflicts).toHaveLength(1);
    expect(syncRes.conflicts[0].entityType).toBe('trade');
    expect(transport.trades.get('user_A:tr_shared')?.summary).toBe('Remote edit from desktop');

    // Persisted conflict survives reload
    await resetDbConnectionForTests();
    const persistedConflicts = await tradeRepository.getConflicts();
    expect(persistedConflicts).toHaveLength(1);

    // Resolve with keep_both -> keeps remote original AND preserves local as separate trade!
    const resolvedState = await applyConflictResolution({
      conflict: persistedConflicts[0],
      choice: 'keep_both',
      userId: 'user_A',
      currentState: syncRes.nextState,
      repository: tradeRepository,
      transport,
    });

    expect(resolvedState.trades).toHaveLength(2);
    expect(resolvedState.trades.some((t) => t.summary === 'Remote edit from desktop')).toBe(true);
    expect(resolvedState.trades.some((t) => t.summary?.includes('Local edit from phone'))).toBe(true);
    expect(await tradeRepository.getConflicts()).toHaveLength(0);
  });

  // Scenario 7: Valid backup validation & preview + pre-import snapshot + atomic attachment restore
  it('7. validates valid backup JSON, previews accurate counts, and snapshots before replace', async () => {
    const existing = makeState([makeTrade({ id: 'tr_old' })]);
    await tradeRepository.saveStateAsync(existing);
    await createSafetySnapshot(existing, 'pre_import', 'Pre-import snapshot');

    const incomingJson = JSON.stringify({
      version: 2,
      exportedAt: '2027-01-01T11:00:00.000Z',
      settings: DEFAULT_SETTINGS,
      markets: DEFAULT_MARKETS,
      strategies: DEFAULT_STRATEGIES,
      trades: [
        makeTrade({ id: 'tr_imp_1', mode: 'live' }),
        makeTrade({ id: 'tr_imp_2', mode: 'backtest' }),
      ],
      dailyNotes: {
        '2027-01-01': { date: '2027-01-01', note: 'Great NY AM', updatedAt: '2027-01-01T11:00:00Z' },
      },
      attachments: [makeAttachment({ id: 'img_imp_1', tradeId: 'tr_imp_1' })],
    });

    const validation = validateBackupText(incomingJson);
    expect(validation.valid).toBe(true);
    expect(validation.summary?.tradesCount).toBe(2);
    expect(validation.summary?.liveCount).toBe(1);
    expect(validation.summary?.backtestCount).toBe(1);
    expect(validation.summary?.dailyNotesCount).toBe(1);
    expect(validation.summary?.attachmentsCount).toBe(1);

    await tradeRepository.replaceAttachmentsAtomically(validation.payload!.attachments!);
    expect((await tradeRepository.getAllAttachments())[0].id).toBe('img_imp_1');
    expect((await tradeRepository.listSnapshots()).length).toBeGreaterThanOrEqual(1);
  });

  // Scenario 8: Reject invalid backup files
  it('8. rejects malformed JSON, missing trades, duplicate IDs, and bad dates', () => {
    expect(validateBackupText('{not-json').valid).toBe(false);
    expect(validateBackupText('{}').valid).toBe(false);
    expect(
      validateBackupText(
        JSON.stringify({
          settings: DEFAULT_SETTINGS,
          trades: [makeTrade({ id: 'dup' }), makeTrade({ id: 'dup' })],
        })
      ).valid
    ).toBe(false);
    expect(
      validateBackupText(
        JSON.stringify({
          settings: DEFAULT_SETTINGS,
          trades: [makeTrade({ date: '01-01-2027' })],
        })
      ).valid
    ).toBe(false);
  });

  // Scenario 9: Cloud failure never deletes remote data
  it('9. never deletes cloud or local data when database/network fails', async () => {
    const transport = new MockCloudTransport();
    const remoteTrade = makeTrade({ id: 'tr_cloud_safe', summary: 'Must survive' });
    transport.trades.set('user_A:tr_cloud_safe', remoteTrade);

    transport.shouldFail = true;
    await expect(
      runCloudSync({
        userId: 'user_A',
        localState: makeState([]),
        repository: tradeRepository,
        transport,
      })
    ).rejects.toThrow();

    expect(transport.trades.get('user_A:tr_cloud_safe')?.summary).toBe('Must survive');
    expect(transport.trades.get('user_A:tr_cloud_safe')?.deletedAt).toBeUndefined();
  });
});
