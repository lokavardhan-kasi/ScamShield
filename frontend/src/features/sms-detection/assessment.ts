import { analysisProvider } from '../analysis/analysis-provider';
import type { AnalysisProvider } from '../analysis/analysis-provider';
import type { AnalysisResult } from '../analysis/types';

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
  analysis: AnalysisResult;
};

export function createManualAssessmentId(): string {
  return `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function createSmsAssessmentRecord(
  sms: IncomingSms,
  provider: AnalysisProvider = analysisProvider,
): Promise<SmsAssessmentRecord> {
  if (!sms.messageId.trim()) {
    throw new TypeError('SMS messageId must not be empty.');
  }
  if (!Number.isFinite(sms.receivedAt) || sms.receivedAt < 0) {
    throw new TypeError('SMS receivedAt must be a non-negative timestamp.');
  }

  const analysis = await provider.analyze(sms.body);
  return {
    assessmentId: sms.messageId,
    sender: sms.sender,
    message: sms.body,
    receivedAt: sms.receivedAt,
    analysis,
  };
}

export function createManualAssessmentRecord(
  message: string,
  provider: AnalysisProvider = analysisProvider,
  assessmentId = createManualAssessmentId(),
): Promise<SmsAssessmentRecord> {
  const receivedAt = Date.now();
  return createSmsAssessmentRecord(
    {
      messageId: assessmentId,
      sender: 'Manual scan',
      body: message,
      receivedAt,
    },
    provider,
  );
}
