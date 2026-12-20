import { router } from 'expo-router';

import { ActionButton, ScamScreen, ScamText, SurfaceCard } from '@/components/scamshield-ui';
import { Spacing } from '@/constants/theme';

export default function HistoryScreen() {
  return (
    <ScamScreen withTabBar contentStyle={{ gap: Spacing.three }}>
      <ScamText variant="screenTitle">Scan history</ScamText>
      <SurfaceCard>
        <ScamText variant="sectionTitle">No saved scans yet</ScamText>
        <ScamText tone="secondary">
          This demo does not store message history. Your scans stay in the current navigation flow.
        </ScamText>
        <ActionButton label="Check a message" onPress={() => router.push('/explore')} />
      </SurfaceCard>
    </ScamScreen>
  );
}
