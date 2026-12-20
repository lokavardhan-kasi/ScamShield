import { ActionButton, ScamScreen, ScamText, SurfaceCard } from '@/components/scamshield-ui';
import { Spacing } from '@/constants/theme';
import { openExternalUrl } from '@/utils/open-external-url';

export default function HelpScreen() {
  return (
    <ScamScreen withTabBar contentStyle={{ gap: Spacing.three }}>
      <ScamText variant="screenTitle">Help and reporting</ScamText>
      <SurfaceCard>
        <ScamText variant="sectionTitle">Lost money or need urgent help?</ScamText>
        <ScamText tone="secondary">
          Call India’s National Cyber Crime Helpline as soon as possible. Keep transaction details
          and messages available.
        </ScamText>
        <ActionButton
          label="Call 1930"
          variant="danger"
          onPress={() => void openExternalUrl('tel:1930', 'the 1930 cybercrime helpline')}
        />
      </SurfaceCard>
      <SurfaceCard>
        <ScamText variant="sectionTitle">Report a cybercrime</ScamText>
        <ScamText tone="secondary">
          Use the official government reporting portal. ScamShield is a warning aid, not an
          official reporting service.
        </ScamText>
        <ActionButton
          label="Open cybercrime.gov.in"
          variant="secondary"
          onPress={() =>
            void openExternalUrl('https://cybercrime.gov.in', 'the official cybercrime portal')
          }
        />
      </SurfaceCard>
    </ScamScreen>
  );
}
