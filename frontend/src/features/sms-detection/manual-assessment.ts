import { analysisProvider } from '../analysis/analysis-provider';
import type { AnalysisProvider } from '../analysis/analysis-provider';
import {
  createManualAssessmentId,
  createManualAssessmentRecord,
} from './assessment';
import type { SmsAssessmentRecord } from './assessment';
import { assessmentStorage } from './assessment-storage';
import type { AssessmentStorage } from './assessment-storage';

export async function createAndSaveManualAssessment(
  message: string,
  storage: AssessmentStorage = assessmentStorage,
  provider: AnalysisProvider = analysisProvider,
  assessmentId = createManualAssessmentId(),
): Promise<SmsAssessmentRecord> {
  const record = await createManualAssessmentRecord(message, provider, assessmentId);
  await storage.saveAssessment(record);
  return record;
}
