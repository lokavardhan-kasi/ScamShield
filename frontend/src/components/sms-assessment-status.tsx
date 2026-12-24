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
  const missing = state.status === 'missing';

  return (
    <ScamScreen>
      <ScamText variant="screenTitle">
        {loading ? 'Loading saved analysis' : 'Saved analysis unavailable'}
      </ScamText>
      <ScamText tone="secondary">
        {loading
          ? 'Please wait while ScamShield retrieves this assessment.'
          : missing
            ? 'This assessment is no longer available. Scan the message again to review it.'
            : 'ScamShield could not retrieve this assessment. Try scanning the message again.'}
      </ScamText>
      <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
    </ScamScreen>
  );
}
