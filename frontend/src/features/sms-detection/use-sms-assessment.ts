import { useEffect, useState } from 'react';

import {
  getTextEngineErrorMessage,
  textEngineAnalysisProvider,
} from '../analysis/text-engine-provider';
import { createManualAssessmentId } from './assessment';
import type { SmsAssessmentRecord } from './assessment';
import { createAndSaveManualAssessment } from './manual-assessment';
import { assessmentStorage } from './assessment-storage';

export type SmsAssessmentLoadState =
  | { status: 'idle' }
  | { status: 'loading'; assessmentId: string; source: 'load' | 'analysis' }
  | { status: 'missing'; assessmentId: string }
  | {
      status: 'error';
      assessmentId: string;
      source: 'load' | 'analysis';
      message?: string;
    }
  | { status: 'loaded'; assessmentId: string; record: SmsAssessmentRecord };

export function useSmsAssessment(
  assessmentId: string,
  message = '',
): SmsAssessmentLoadState {
  const [state, setState] = useState<SmsAssessmentLoadState>({ status: 'idle' });
  const [manualAssessmentId] = useState(createManualAssessmentId);
  const targetAssessmentId = assessmentId || (message ? manualAssessmentId : '');

  useEffect(() => {
    if (!targetAssessmentId) {
      return;
    }

    let active = true;
    const loadAssessment = assessmentId
      ? assessmentStorage.getAssessment(assessmentId)
      : createAndSaveManualAssessment(
          message,
          assessmentStorage,
          textEngineAnalysisProvider,
          targetAssessmentId,
        );
    void loadAssessment
      .then((record) => {
        if (active) {
          setState(
            record
              ? { status: 'loaded', assessmentId: targetAssessmentId, record }
              : { status: 'missing', assessmentId: targetAssessmentId },
          );
        }
      })
      .catch((error: unknown) => {
        const source = assessmentId ? 'load' : 'analysis';
        console.error(
          source === 'load'
            ? 'Could not load the saved SMS assessment.'
            : 'Could not analyze and save the message assessment.',
          error,
        );
        if (active) {
          setState({
            status: 'error',
            assessmentId: targetAssessmentId,
            source,
            message: source === 'analysis' ? getTextEngineErrorMessage(error) : undefined,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [assessmentId, message, targetAssessmentId]);

  if (!targetAssessmentId) {
    return { status: 'idle' };
  }
  if (state.status !== 'idle' && state.assessmentId === targetAssessmentId) {
    return state;
  }
  return {
    status: 'loading',
    assessmentId: targetAssessmentId,
    source: assessmentId ? 'load' : 'analysis',
  };
}
