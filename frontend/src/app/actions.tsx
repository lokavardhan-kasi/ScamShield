import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';

import {
  ActionButton,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { SmsAssessmentStatus } from '@/components/sms-assessment-status';
import { Colors, Spacing } from '@/constants/theme';
import { analyzeMessage } from '@/features/analysis/rule-based-analyzer';
import { getRouteParam } from '@/features/analysis/route-params';
import { useSmsAssessment } from '@/features/sms-detection/use-sms-assessment';
import { openExternalUrl } from '@/utils/open-external-url';
import { HOME_ROUTE } from '@/utils/routes';

export default function ActionsScreen() {
  const params = useLocalSearchParams<{
    assessmentId?: string | string[];
    message?: string | string[];
  }>();
  const assessmentId = getRouteParam(params.assessmentId);
  const messageParam = getRouteParam(params.message);
  const storedAssessment = useSmsAssessment(assessmentId);
  const localAnalysis = useMemo(
    () => (assessmentId ? undefined : analyzeMessage(messageParam)),
    [assessmentId, messageParam],
  );
  const isStoredAssessment = storedAssessment.status === 'loaded';
  const message = isStoredAssessment ? storedAssessment.record.message : messageParam;
  const analysis = isStoredAssessment ? storedAssessment.record.analysis : localAnalysis;
  const findingIds = new Set(analysis?.findings.map((finding) => finding.id) ?? []);
  const urgent =
    analysis?.riskLevel === 'High' ||
    findingIds.has('payment-pressure') ||
    findingIds.has('digital-arrest');
  const needsOtpWarning = findingIds.has('otp-request');

  if (assessmentId && storedAssessment.status !== 'loaded') {
    return <SmsAssessmentStatus state={storedAssessment} />;
  }

  if (!message || !analysis) {
    return (
      <ScamScreen>
        <ScamText variant="screenTitle">Recommendations unavailable</ScamText>
        <ScamText tone="secondary">Return to Scan and analyse a message first.</ScamText>
        <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
      </ScamScreen>
    );
  }

  return (
    <ScamScreen>
      <ActionButton
        label="Back"
        variant="secondary"
        onPress={() =>
          router.canGoBack()
            ? router.back()
            : router.replace({
                pathname: '/result',
                params: assessmentId ? { assessmentId } : { message },
              })
        }
        style={styles.backButton}
      />
      <ScamText variant="screenTitle">What to do now</ScamText>

      <SurfaceCard style={styles.warningCard}>
        <ScamText tone="onPrimary" variant="sectionTitle">
          {urgent ? 'Pause. Do not pay.' : 'Pause and verify first.'}
        </ScamText>
        {needsOtpWarning ? (
          <ScamText tone="onPrimary">
            Never share an OTP, PIN or password with the sender.
          </ScamText>
        ) : null}
        {findingIds.has('remote-access') ? (
          <ScamText tone="onPrimary">
            Do not install an app or share your screen at the sender’s request.
          </ScamText>
        ) : null}
        {findingIds.has('digital-arrest') ? (
          <ScamText tone="onPrimary">
            Police do not arrest people over video calls or demand money to end an investigation.
          </ScamText>
        ) : null}
        {!needsOtpWarning &&
        !findingIds.has('remote-access') &&
        !findingIds.has('digital-arrest') ? (
          <ScamText tone="onPrimary">
            Don’t act on urgent requests until you have verified them independently.
          </ScamText>
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={styles.stepsCard}>
        <ScamText variant="sectionTitle">Recommended steps</ScamText>
        {analysis.recommendations.map((step, index) => (
          <View key={step.title} style={styles.stepRow}>
            <View style={styles.stepNumber}>
              <ScamText tone="onPrimary" variant="label">
                {index + 1}
              </ScamText>
            </View>
            <View style={styles.stepCopy}>
              <ScamText variant="label">{step.title}</ScamText>
              <ScamText tone="secondary" variant="small">
                {step.description}
              </ScamText>
            </View>
          </View>
        ))}
      </SurfaceCard>

      <ScamText variant="sectionTitle">Report it officially</ScamText>
      <ActionButton
        label="Call 1930"
        variant="danger"
        onPress={() => void openExternalUrl('tel:1930', 'the 1930 cybercrime helpline')}
      />
      <ActionButton
        label="Report on cybercrime.gov.in"
        variant="secondary"
        onPress={() =>
          void openExternalUrl('https://cybercrime.gov.in', 'the official cybercrime portal')
        }
      />
      <ActionButton label="Return to Home" onPress={() => router.replace(HOME_ROUTE)} />
      <ScamText tone="secondary" variant="small" style={styles.footer}>
        If money has already been lost, call 1930 as soon as possible. Keep screenshots, numbers,
        and transaction details.
      </ScamText>
    </ScamScreen>
  );
}

const styles = StyleSheet.create({
  backButton: {
    alignSelf: 'flex-start',
  },
  warningCard: {
    gap: Spacing.two,
    backgroundColor: Colors.light.primary,
  },
  stepsCard: {
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.backgroundSelected,
  },
  stepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  stepCopy: {
    flex: 1,
    gap: Spacing.one,
  },
  footer: {
    textAlign: 'center',
  },
});
