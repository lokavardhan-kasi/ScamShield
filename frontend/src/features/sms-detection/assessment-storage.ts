import type { SQLiteDatabase } from 'expo-sqlite';

import type {
  AnalysisResult,
  MessageAnalysis,
  RiskLevel,
  TextEngineModelLabel,
} from '@/features/analysis/types';
import type { SmsAssessmentRecord } from './assessment';

export const MAX_STORED_ASSESSMENTS = 100;

export interface AssessmentStorage {
  saveAssessment(record: SmsAssessmentRecord): Promise<void>;
  getAssessment(assessmentId: string): Promise<SmsAssessmentRecord | null>;
  deleteAssessment(assessmentId: string): Promise<void>;
}

type DatabaseFactory = () => Promise<SQLiteDatabase>;

async function openAssessmentDatabase(): Promise<SQLiteDatabase> {
  const SQLite = await import('expo-sqlite');
  return SQLite.openDatabaseAsync('sms-assessments.db');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRiskLevel(value: unknown): value is RiskLevel {
  return value === 'Low' || value === 'Medium' || value === 'High';
}

function isMessageAnalysis(value: unknown): value is MessageAnalysis {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    value.score >= 0 &&
    value.score <= 100 &&
    isRiskLevel(value.riskLevel) &&
    typeof value.category === 'string' &&
    typeof value.summary === 'string' &&
    Array.isArray(value.reasons) &&
    value.reasons.every((reason) => typeof reason === 'string') &&
    Array.isArray(value.findings) &&
    value.findings.every(
      (finding) =>
        isObject(finding) &&
        typeof finding.id === 'string' &&
        typeof finding.phrase === 'string' &&
        typeof finding.title === 'string' &&
        typeof finding.explanation === 'string',
    ) &&
    Array.isArray(value.recommendations) &&
    value.recommendations.every(
      (recommendation) =>
        isObject(recommendation) &&
        typeof recommendation.title === 'string' &&
        typeof recommendation.description === 'string',
    )
  );
}

function isTextEngineModelLabel(value: unknown): value is TextEngineModelLabel {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4;
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isObject(value)) {
    return false;
  }

  if (value.kind === 'rule-based') {
    return isMessageAnalysis(value.analysis);
  }

  return (
    value.kind === 'text-engine' &&
    isTextEngineModelLabel(value.modelLabel) &&
    typeof value.containsUrls === 'boolean' &&
    value.urlAnalysis === 'not_executed'
  );
}

function isSmsAssessmentRecord(value: unknown): value is SmsAssessmentRecord {
  return (
    isObject(value) &&
    typeof value.assessmentId === 'string' &&
    value.assessmentId.length > 0 &&
    typeof value.sender === 'string' &&
    typeof value.message === 'string' &&
    typeof value.receivedAt === 'number' &&
    Number.isFinite(value.receivedAt) &&
    isAnalysisResult(value.analysis)
  );
}

function normalizeSmsAssessmentRecord(value: unknown): SmsAssessmentRecord | null {
  if (!isObject(value)) {
    return null;
  }
  if (isSmsAssessmentRecord(value)) {
    return value;
  }
  if (
    typeof value.assessmentId === 'string' &&
    value.assessmentId.length > 0 &&
    typeof value.sender === 'string' &&
    typeof value.message === 'string' &&
    typeof value.receivedAt === 'number' &&
    Number.isFinite(value.receivedAt) &&
    isMessageAnalysis(value.analysis)
  ) {
    return {
      assessmentId: value.assessmentId,
      sender: value.sender,
      message: value.message,
      receivedAt: value.receivedAt,
      analysis: { kind: 'rule-based', analysis: value.analysis },
    };
  }
  return null;
}

export class SQLiteAssessmentStorage implements AssessmentStorage {
  private databasePromise?: Promise<SQLiteDatabase>;

  constructor(private readonly databaseFactory: DatabaseFactory = openAssessmentDatabase) {}

  async saveAssessment(record: SmsAssessmentRecord): Promise<void> {
    if (!isSmsAssessmentRecord(record)) {
      throw new TypeError('Cannot store an invalid SMS assessment.');
    }

    const database = await this.getDatabase();
    await database.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync(
        `INSERT INTO sms_assessments (assessment_id, record_json, saved_at)
         VALUES (?, ?, ?)
         ON CONFLICT(assessment_id) DO UPDATE SET
           record_json = excluded.record_json,
           saved_at = excluded.saved_at`,
        record.assessmentId,
        JSON.stringify(record),
        Date.now(),
      );
      await transaction.runAsync(
        `DELETE FROM sms_assessments
         WHERE assessment_id NOT IN (
           SELECT assessment_id FROM sms_assessments
           ORDER BY saved_at DESC, rowid DESC
           LIMIT ?
         )`,
        MAX_STORED_ASSESSMENTS,
      );
    });
  }

  async getAssessment(assessmentId: string): Promise<SmsAssessmentRecord | null> {
    const database = await this.getDatabase();
    const row = await database.getFirstAsync<{ record_json: string }>(
      'SELECT record_json FROM sms_assessments WHERE assessment_id = ?',
      assessmentId,
    );
    if (!row) {
      return null;
    }

    let record: unknown;
    try {
      record = JSON.parse(row.record_json);
    } catch (error) {
      throw new Error(`Stored SMS assessment "${assessmentId}" contains invalid JSON.`, {
        cause: error,
      });
    }
    const normalizedRecord = normalizeSmsAssessmentRecord(record);
    if (!normalizedRecord || normalizedRecord.assessmentId !== assessmentId) {
      throw new Error(`Stored SMS assessment "${assessmentId}" is invalid.`);
    }
    return normalizedRecord;
  }

  async deleteAssessment(assessmentId: string): Promise<void> {
    const database = await this.getDatabase();
    await database.runAsync(
      'DELETE FROM sms_assessments WHERE assessment_id = ?',
      assessmentId,
    );
  }

  private getDatabase(): Promise<SQLiteDatabase> {
    if (!this.databasePromise) {
      this.databasePromise = this.databaseFactory()
        .then(async (database) => {
          await database.execAsync(
            `CREATE TABLE IF NOT EXISTS sms_assessments (
              assessment_id TEXT PRIMARY KEY NOT NULL,
              record_json TEXT NOT NULL,
              saved_at INTEGER NOT NULL
            )`,
          );
          return database;
        })
        .catch((error: unknown) => {
          this.databasePromise = undefined;
          throw error;
        });
    }
    return this.databasePromise;
  }
}

export const assessmentStorage: AssessmentStorage = new SQLiteAssessmentStorage();
