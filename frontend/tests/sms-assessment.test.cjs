const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');

require.extensions['.ts'] = function loadTypeScript(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  module._compile(output, filename);
};

const { analyzeMessage } = require('../src/features/analysis/rule-based-analyzer.ts');
const {
  RuleBasedAnalysisProvider,
} = require('../src/features/analysis/analysis-provider.ts');
const { createSmsAssessmentRecord } = require('../src/features/sms-detection/assessment.ts');
const {
  createAndSaveManualAssessment,
} = require('../src/features/sms-detection/manual-assessment.ts');
const {
  createAssessmentNotificationLink,
  mapRuntimePermissionStatus,
} = require('../src/features/sms-detection/sms-android.ts');
const { processIncomingSmsTask } = require('../src/features/sms-detection/sms-headless-task.ts');
const {
  MAX_STORED_ASSESSMENTS,
  SQLiteAssessmentStorage,
} = require('../src/features/sms-detection/assessment-storage.ts');

const asRuleBased = (analysis) => ({ kind: 'rule-based', analysis });

class NodeSqliteDatabase {
  constructor() {
    this.database = new DatabaseSync(':memory:');
  }

  async execAsync(source) {
    this.database.exec(source);
  }

  async runAsync(source, ...params) {
    return this.database.prepare(source).run(...params);
  }

  async getFirstAsync(source, ...params) {
    return this.database.prepare(source).get(...params) ?? null;
  }

  async withExclusiveTransactionAsync(task) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      await task(this);
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  close() {
    this.database.close();
  }
}

async function createTestRecord(messageId, receivedAt = 1_700_000_000_000) {
  return createSmsAssessmentRecord({
    messageId,
    sender: '+15551234567',
    body: 'Your bank account will be blocked. Share your OTP now.',
    receivedAt,
  });
}

test('rule-based provider delegates asynchronously without changing analyzer output', async () => {
  const calls = [];
  const provider = new RuleBasedAnalysisProvider((message) => {
    calls.push(message);
    return analyzeMessage(message);
  });
  const message = 'Share your OTP now.';

  assert.deepEqual(await provider.analyze(message), asRuleBased(analyzeMessage(message)));
  assert.deepEqual(calls, [message]);
});

test('assessment adapter preserves SMS metadata and delegates analysis', async () => {
  const sms = {
    messageId: 'message-123',
    sender: '+15551234567',
    body: 'Your bank account will be blocked. Share your OTP now.',
    receivedAt: 1_700_000_000_000,
  };

  const providerCalls = [];
  const record = await createSmsAssessmentRecord(sms, {
    async analyze(message) {
      providerCalls.push(message);
      await Promise.resolve();
      return asRuleBased(analyzeMessage(message));
    },
  });

  assert.deepEqual(record, {
    assessmentId: sms.messageId,
    sender: sms.sender,
    message: sms.body,
    receivedAt: sms.receivedAt,
    analysis: asRuleBased(analyzeMessage(sms.body)),
  });
  assert.deepEqual(providerCalls, [sms.body]);
});

test('incoming SMS defaults to rule analysis with a notification-compatible risk level', async () => {
  const record = await createTestRecord('notification-compatible');

  assert.equal(record.analysis.kind, 'rule-based');
  assert.ok(['Low', 'Medium', 'High'].includes(record.analysis.analysis.riskLevel));
});

test('headless SMS task awaits provider analysis before saving and notifying', async () => {
  const sms = {
    messageId: 'message-headless',
    sender: '+15551234567',
    body: 'Your bank account will be blocked. Share your OTP now.',
    receivedAt: 1_700_000_000_000,
  };
  let savedAssessment;
  const calls = [];
  let releaseAnalysis;
  const analysisGate = new Promise((resolve) => {
    releaseAnalysis = resolve;
  });
  const queue = {
    async listPending() {
      return [sms];
    },
    async acknowledge(messageId) {
      calls.push(`acknowledge:${messageId}`);
    },
    async retry() {
      assert.fail('A successfully saved SMS should not be retried.');
    },
  };
  const notifier = {
    async notifyAssessment(record) {
      calls.push(`notify:${record.assessmentId}`);
      return 'posted';
    },
  };

  const processing = processIncomingSmsTask(sms, {
    async saveAssessment(record) {
      calls.push('save');
      savedAssessment = record;
    },
    async getAssessment() {
      return null;
    },
    async deleteAssessment() {},
  }, queue, notifier, {
    async analyze(message) {
      calls.push(`analyze:${message}`);
      await analysisGate;
      return asRuleBased(analyzeMessage(message));
    },
  });

  await Promise.resolve();
  assert.equal(savedAssessment, undefined);
  releaseAnalysis();
  await processing;
  assert.deepEqual(savedAssessment, await createSmsAssessmentRecord(sms));
  assert.deepEqual(calls, [
    `analyze:${sms.body}`,
    'save',
    `notify:${sms.messageId}`,
    `acknowledge:${sms.messageId}`,
  ]);
});

test('manual assessments are saved and can be reused without another provider call', async (context) => {
  const database = new NodeSqliteDatabase();
  context.after(() => database.close());
  const storage = new SQLiteAssessmentStorage(async () => database);
  let providerCalls = 0;
  const provider = {
    async analyze(message) {
      providerCalls += 1;
      return asRuleBased(analyzeMessage(message));
    },
  };
  const record = await createAndSaveManualAssessment(
    'Your account will be blocked. Share your OTP now.',
    storage,
    provider,
    'manual-assessment-1',
  );

  assert.deepEqual(await storage.getAssessment(record.assessmentId), record);
  assert.equal(providerCalls, 1);
});

test('manual assessment provider failures do not save partial assessments', async () => {
  let saveCalled = false;
  await assert.rejects(
    createAndSaveManualAssessment(
      'A message that cannot be analyzed.',
      {
        async saveAssessment() {
          saveCalled = true;
        },
        async getAssessment() {
          return null;
        },
        async deleteAssessment() {},
      },
      {
        async analyze() {
          throw new Error('Manual analysis failed');
        },
      },
      'manual-failure',
    ),
    /Manual analysis failed/,
  );
  assert.equal(saveCalled, false);
});

test('headless SMS task rejects malformed envelopes without saving', async () => {
  let saveCalled = false;
  const storage = {
    async saveAssessment() {
      saveCalled = true;
    },
    async getAssessment() {
      return null;
    },
    async deleteAssessment() {},
  };

  await assert.rejects(
    processIncomingSmsTask({ messageId: 'missing-body' }, storage, {
      async listPending() {
        return [];
      },
      async acknowledge() {},
      async retry() {},
    }),
    /invalid message envelope/,
  );
  assert.equal(saveCalled, false);
});

test('headless SMS task retries the queued message when SQLite persistence fails', async () => {
  const sms = {
    messageId: 'message-retry',
    sender: '+15551234567',
    body: 'Your bank account will be blocked. Share your OTP now.',
    receivedAt: 1_700_000_000_000,
  };
  const calls = [];
  let notificationCalled = false;

  await assert.rejects(
    processIncomingSmsTask(
      sms,
      {
        async saveAssessment() {
          calls.push('save');
          throw new Error('SQLite unavailable');
        },
        async getAssessment() {
          return null;
        },
        async deleteAssessment() {},
      },
      {
        async listPending() {
          return [sms];
        },
        async acknowledge() {
          calls.push('acknowledge');
        },
        async retry(messageId) {
          calls.push(`retry:${messageId}`);
        },
      },
      {
        async notifyAssessment() {
          notificationCalled = true;
          return 'posted';
        },
      },
    ),
    /SQLite unavailable/,
  );

  assert.deepEqual(calls, ['save', 'retry:message-retry']);
  assert.equal(notificationCalled, false);
});

test('headless SMS task retries and does not save when provider analysis fails', async () => {
  const sms = {
    messageId: 'message-analysis-failure',
    sender: '+15551234567',
    body: 'Your bank account will be blocked.',
    receivedAt: 1_700_000_000_000,
  };
  const calls = [];

  await assert.rejects(
    processIncomingSmsTask(
      sms,
      {
        async saveAssessment() {
          calls.push('save');
        },
        async getAssessment() {
          return null;
        },
        async deleteAssessment() {},
      },
      {
        async listPending() {
          return [sms];
        },
        async acknowledge() {
          calls.push('acknowledge');
        },
        async retry(messageId) {
          calls.push(`retry:${messageId}`);
        },
      },
      {
        async notifyAssessment() {
          calls.push('notify');
          return 'posted';
        },
      },
      {
        async analyze() {
          throw new Error('Analysis provider unavailable');
        },
      },
    ),
    /Analysis provider unavailable/,
  );

  assert.deepEqual(calls, ['retry:message-analysis-failure']);
});

test('headless retries reuse the saved assessment without analyzing it again', async () => {
  const sms = {
    messageId: 'message-notification-dedupe',
    sender: '+15551234567',
    body: 'Your bank account will be blocked. Share your OTP now.',
    receivedAt: 1_700_000_000_000,
  };
  const records = new Map();
  const deliveredIds = new Set();
  let notificationCount = 0;
  let providerCallCount = 0;
  let shouldFailNotification = true;
  const notifier = {
    async notifyAssessment(record) {
      if (shouldFailNotification) {
        shouldFailNotification = false;
        throw new Error('Notification temporarily unavailable');
      }
      if (deliveredIds.has(record.assessmentId)) {
        return 'duplicate';
      }
      deliveredIds.add(record.assessmentId);
      notificationCount += 1;
      return 'posted';
    },
  };
  const storage = {
    async saveAssessment(record) {
      records.set(record.assessmentId, record);
    },
    async getAssessment(assessmentId) {
      return records.get(assessmentId) ?? null;
    },
    async deleteAssessment() {},
  };
  const queue = {
    async listPending() {
      return [sms];
    },
    async acknowledge() {},
    async retry() {},
  };
  const provider = {
    async analyze(message) {
      providerCallCount += 1;
      return asRuleBased(analyzeMessage(message));
    },
  };

  await assert.rejects(
    processIncomingSmsTask(sms, storage, queue, notifier, provider),
    /Notification temporarily unavailable/,
  );
  await processIncomingSmsTask(sms, storage, queue, notifier, provider);

  assert.equal(providerCallCount, 1);
  assert.equal(notificationCount, 1);
});

test('permission status distinguishes not requested, denied, granted, and permanently denied', () => {
  assert.deepEqual(
    mapRuntimePermissionStatus({ sms: 'notRequested', notifications: 'notRequested' }),
    { sms: 'notRequested', notifications: 'notRequested' },
  );
  assert.deepEqual(
    mapRuntimePermissionStatus({ sms: 'denied', notifications: 'denied' }),
    { sms: 'denied', notifications: 'denied' },
  );
  assert.deepEqual(
    mapRuntimePermissionStatus({ sms: 'granted', notifications: 'granted' }),
    { sms: 'granted', notifications: 'granted' },
  );
  assert.deepEqual(
    mapRuntimePermissionStatus({
      sms: 'permanentlyDenied',
      notifications: 'permanentlyDenied',
    }),
    { sms: 'permanentlyDenied', notifications: 'permanentlyDenied' },
  );
  assert.throws(
    () => mapRuntimePermissionStatus({ sms: 'unknown', notifications: 'granted' }),
    /invalid SMS permission status/,
  );
});

test('notification tap link carries the stored assessment ID to the Result route', () => {
  const assessmentId = 'sms/id with spaces';
  const link = createAssessmentNotificationLink('frontend', assessmentId);
  const url = new URL(link);

  assert.equal(url.protocol, 'frontend:');
  assert.equal(url.hostname, 'result');
  assert.equal(url.searchParams.get('assessmentId'), assessmentId);
});

test('cold-start notification deep link opens the stored Result assessment', () => {
  const assessmentId = 'cold-assessment';
  const link = createAssessmentNotificationLink('frontend', assessmentId);
  const launchUrl = new URL(link);

  assert.equal(launchUrl.hostname, 'result');
  assert.equal(launchUrl.searchParams.get('assessmentId'), assessmentId);
});

test('warm-start notification deep link opens the stored Result assessment', () => {
  const assessmentId = 'warm-assessment';
  const link = createAssessmentNotificationLink('frontend', assessmentId);
  const eventUrl = new URL(link);

  assert.equal(eventUrl.hostname, 'result');
  assert.equal(eventUrl.searchParams.get('assessmentId'), assessmentId);
});

test('assessment storage retrieves, deletes, and reports missing records', async (context) => {
  const database = new NodeSqliteDatabase();
  context.after(() => database.close());
  const storage = new SQLiteAssessmentStorage(async () => database);
  const record = await createTestRecord('message-123');

  await storage.saveAssessment(record);
  assert.deepEqual(await storage.getAssessment(record.assessmentId), record);

  await storage.deleteAssessment(record.assessmentId);
  assert.equal(await storage.getAssessment(record.assessmentId), null);
});

test('assessment storage loads legacy untagged rule-based records', async (context) => {
  const database = new NodeSqliteDatabase();
  context.after(() => database.close());
  const storage = new SQLiteAssessmentStorage(async () => database);
  const record = await createTestRecord('legacy-message');
  const legacyRecord = {
    ...record,
    analysis: record.analysis.analysis,
  };

  await storage.saveAssessment(record);
  await database.runAsync(
    'UPDATE sms_assessments SET record_json = ? WHERE assessment_id = ?',
    JSON.stringify(legacyRecord),
    record.assessmentId,
  );

  assert.deepEqual(await storage.getAssessment(record.assessmentId), record);
});

test('assessment storage persists the Text Engine model result without changing its class', async (context) => {
  const database = new NodeSqliteDatabase();
  context.after(() => database.close());
  const storage = new SQLiteAssessmentStorage(async () => database);
  const record = await createAndSaveManualAssessment(
    'A message containing a URL: https://example.com',
    storage,
    {
      async analyze() {
        return {
          kind: 'text-engine',
          modelLabel: 3,
          containsUrls: true,
          urlAnalysis: 'not_executed',
        };
      },
    },
    'text-engine-assessment',
  );

  assert.deepEqual(record.analysis, {
    kind: 'text-engine',
    modelLabel: 3,
    containsUrls: true,
    urlAnalysis: 'not_executed',
  });
  assert.deepEqual(await storage.getAssessment(record.assessmentId), record);
});

test('assessment storage retains only the newest bounded set', async (context) => {
  const database = new NodeSqliteDatabase();
  context.after(() => database.close());
  const storage = new SQLiteAssessmentStorage(async () => database);

  for (let index = 0; index <= MAX_STORED_ASSESSMENTS; index += 1) {
    await storage.saveAssessment(
      await createTestRecord(`message-${index}`, 1_700_000_000_000 + index),
    );
  }

  assert.equal(await storage.getAssessment('message-0'), null);
  assert.ok(await storage.getAssessment(`message-${MAX_STORED_ASSESSMENTS}`));
  const count = await database.getFirstAsync(
    'SELECT COUNT(*) AS count FROM sms_assessments',
  );
  assert.equal(count.count, MAX_STORED_ASSESSMENTS);
});
