import type { AssessmentStorage } from './assessment-storage';
import {
  assessmentStorage,
} from './assessment-storage';
import { analysisProvider } from '../analysis/analysis-provider';
import type { AnalysisProvider } from '../analysis/analysis-provider';
import { createSmsAssessmentRecord } from './assessment';
import type { IncomingSms } from './assessment';
import type { SmsPendingQueue } from './sms-pending-queue';
import { smsPendingQueue } from './sms-pending-queue';
import type { SmsAssessmentNotifier } from './sms-android';
import { smsAssessmentNotifier } from './sms-android';

export const SMS_HEADLESS_TASK_NAME = 'ScamShieldIncomingSms';

function isIncomingSms(value: unknown): value is IncomingSms {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const sms = value as Record<string, unknown>;
  return (
    typeof sms.messageId === 'string' &&
    typeof sms.sender === 'string' &&
    typeof sms.body === 'string' &&
    typeof sms.receivedAt === 'number' &&
    Number.isFinite(sms.receivedAt)
  );
}

export async function processIncomingSmsTask(
  payload: unknown,
  storage: AssessmentStorage = assessmentStorage,
  queue: SmsPendingQueue = smsPendingQueue,
  notifier: SmsAssessmentNotifier = smsAssessmentNotifier,
  provider: AnalysisProvider = analysisProvider,
): Promise<void> {
  if (!isIncomingSms(payload)) {
    throw new TypeError('Headless SMS task received an invalid message envelope.');
  }

  const pendingMessages = await queue.listPending();
  for (let index = 0; index < pendingMessages.length; index += 1) {
    const sms = pendingMessages[index];
    try {
      const savedAssessment = await storage.getAssessment(sms.messageId);
      const assessment =
        savedAssessment ?? (await createSmsAssessmentRecord(sms, provider));
      if (!savedAssessment) {
        await storage.saveAssessment(assessment);
      }
      await notifier.notifyAssessment(assessment);
      await queue.acknowledge(sms.messageId);
    } catch (error) {
      let retryError: unknown;
      let retryFailed = false;
      for (const pendingSms of pendingMessages.slice(index)) {
        try {
          await queue.retry(pendingSms.messageId);
        } catch (error) {
          if (!retryFailed) {
            retryError = error;
            retryFailed = true;
          }
        }
      }
      if (retryFailed) {
        throw new Error('Could not release the failed SMS queue item for retry.', {
          cause: retryError,
        });
      }
      throw error;
    }
  }
}
