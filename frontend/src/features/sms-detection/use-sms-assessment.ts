import { useEffect, useState } from 'react';

import type { SmsAssessmentRecord } from './assessment';
import { assessmentStorage } from './assessment-storage';

export type SmsAssessmentLoadState =
  | { status: 'idle' }
  | { status: 'loading'; assessmentId: string }
  | { status: 'missing'; assessmentId: string }
  | { status: 'error'; assessmentId: string }
  | { status: 'loaded'; assessmentId: string; record: SmsAssessmentRecord };

export function useSmsAssessment(assessmentId: string): SmsAssessmentLoadState {
  const [state, setState] = useState<SmsAssessmentLoadState>({ status: 'idle' });

  useEffect(() => {
    if (!assessmentId) {
      return;
    }

    let active = true;
    void assessmentStorage
      .getAssessment(assessmentId)
      .then((record) => {
        if (active) {
          setState(
            record
              ? { status: 'loaded', assessmentId, record }
              : { status: 'missing', assessmentId },
          );
        }
      })
      .catch((error: unknown) => {
        console.error('Could not load the saved SMS assessment.', error);
        if (active) {
          setState({ status: 'error', assessmentId });
        }
      });

    return () => {
      active = false;
    };
  }, [assessmentId]);

  if (!assessmentId) {
    return { status: 'idle' };
  }
  if (state.status !== 'idle' && state.assessmentId === assessmentId) {
    return state;
  }
  return { status: 'loading', assessmentId };
}
