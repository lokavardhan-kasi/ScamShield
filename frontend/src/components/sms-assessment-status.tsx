import { router } from 'expo-router';

import { ActionButton, ScamScreen, ScamText } from '@/components/scamshield-ui';
import type { SmsAssessmentLoadState } from '@/features/sms-detection/use-sms-assessment';

type Props = {
  state: SmsAssessmentLoadState;
};

export function SmsAssessmentStatus({ state }: Props) {
  if (state.status === 'loaded') {
    return null;
  }

  const loading = state.status === 'loading' || state.status === 'idle';
  const analyzing = state.status === 'loading' && state.source === 'analysis';
  const missing = state.status === 'missing';

  return (
    <ScamScreen>
      <ScamText variant="screenTitle">
        {loading
          ? analyzing
            ? 'Analyzing message'
            : 'Loading saved analysis'
          : 'Saved analysis unavailable'}
      </ScamText>
      <ScamText tone="secondary">
        {loading
          ? analyzing
            ? 'Please wait while the Text Engine analyzes and saves this message. Its first request may take longer while the model loads.'
            : 'Please wait while ScamShield retrieves this assessment.'
          : missing
            ? 'This assessment is no longer available. Scan the message again to review it.'
            : state.status === 'error' && state.source === 'analysis'
              ? state.message ?? 'ScamShield could not analyze or save this message. Try again.'
              : 'ScamShield could not retrieve this assessment. Try scanning the message again.'}
      </ScamText>
      <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
    </ScamScreen>
  );
}
