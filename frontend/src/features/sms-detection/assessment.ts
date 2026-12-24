import { analyzeMessage } from '../analysis/rule-based-analyzer';
import type { MessageAnalysis } from '../analysis/types';

export type IncomingSms = {
  messageId: string;
  sender: string;
  body: string;
  receivedAt: number;
};

export type SmsAssessmentRecord = {
  assessmentId: string;
  sender: string;
  message: string;
  receivedAt: number;
  analysis: MessageAnalysis;
};

export function createSmsAssessmentRecord(sms: IncomingSms): SmsAssessmentRecord {
  if (!sms.messageId.trim()) {
    throw new TypeError('SMS messageId must not be empty.');
  }
  if (!Number.isFinite(sms.receivedAt) || sms.receivedAt < 0) {
    throw new TypeError('SMS receivedAt must be a non-negative timestamp.');
  }

  return {
    assessmentId: sms.messageId,
    sender: sms.sender,
    message: sms.body,
    receivedAt: sms.receivedAt,
    analysis: analyzeMessage(sms.body),
  };
}
