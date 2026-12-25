import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  ActionButton,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { SmsAssessmentStatus } from '@/components/sms-assessment-status';
import { Colors, Spacing } from '@/constants/theme';
import { getRouteParam } from '@/features/analysis/route-params';
import { TEXT_ENGINE_MODEL_LABELS } from '@/features/analysis/types';
import type { RiskLevel } from '@/features/analysis/types';
import { useSmsAssessment } from '@/features/sms-detection/use-sms-assessment';

const riskColors: Record<RiskLevel, string> = {
  Low: '#25734B',
  Medium: '#9A5A00',
  High: Colors.light.danger,
};

export default function ResultScreen() {
  const params = useLocalSearchParams<{
    assessmentId?: string | string[];
    message?: string | string[];
  }>();
  const assessmentId = getRouteParam(params.assessmentId);
  const messageParam = getRouteParam(params.message);
  const storedAssessment = useSmsAssessment(assessmentId, messageParam);
  const isStoredAssessment = storedAssessment.status === 'loaded';
  const message = isStoredAssessment ? storedAssessment.record.message : messageParam;
  const analysis = isStoredAssessment ? storedAssessment.record.analysis : undefined;
  const ruleAnalysis = analysis?.kind === 'rule-based' ? analysis.analysis : undefined;
  const textEngineAnalysis = analysis?.kind === 'text-engine' ? analysis : undefined;
  const resolvedAssessmentId = isStoredAssessment
    ? storedAssessment.record.assessmentId
    : assessmentId;

  if ((assessmentId || messageParam) && storedAssessment.status !== 'loaded') {
    return <SmsAssessmentStatus state={storedAssessment} />;
  }

  if (!message || !analysis) {
    return (
      <ScamScreen>
        <ScamText variant="screenTitle">No message to analyse</ScamText>
        <ScamText tone="secondary">Return to Scan and enter a message first.</ScamText>
        <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
      </ScamScreen>
    );
  }

  const riskColor = ruleAnalysis ? riskColors[ruleAnalysis.riskLevel] : undefined;

  return (
    <ScamScreen>
      <ActionButton
        label="Back to message"
        variant="secondary"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))}
        style={styles.backButton}
      />

      {ruleAnalysis && riskColor ? (
        <>
          <SurfaceCard style={styles.scoreCard}>
            <View style={[styles.scoreCircle, { borderColor: riskColor }]}>
              <ScamText variant="large" style={{ color: riskColor }}>
                {ruleAnalysis.score}
              </ScamText>
              <ScamText tone="secondary" variant="small">
                / 100
              </ScamText>
            </View>
            <View style={[styles.riskBadge, { backgroundColor: riskColor }]}>
              <ScamText tone="onPrimary" variant="label">
                {ruleAnalysis.riskLevel.toUpperCase()} RISK
              </ScamText>
            </View>
            <ScamText variant="sectionTitle" style={styles.category}>
              {ruleAnalysis.category}
            </ScamText>
            <ScamText tone="secondary" style={styles.summary}>
              {ruleAnalysis.summary}
            </ScamText>
          </SurfaceCard>

          <View style={styles.riskLevels}>
            {(['Low', 'Medium', 'High'] as const).map((level) => {
              const selected = ruleAnalysis.riskLevel === level;
              return (
                <View
                  key={level}
                  style={[
                    styles.riskLevel,
                    {
                      backgroundColor: selected
                        ? riskColors[level]
                        : Colors.light.backgroundSelected,
                      borderColor: selected
                        ? riskColors[level]
                        : Colors.light.backgroundSelected,
                    },
                  ]}>
                  <ScamText
                    tone={selected ? 'onPrimary' : 'secondary'}
                    variant="small"
                    style={styles.riskLevelText}>
                    {level}
                  </ScamText>
                </View>
              );
            })}
          </View>

          <SurfaceCard style={styles.reasonsCard}>
            <ScamText variant="sectionTitle">Why we flagged it</ScamText>
            {ruleAnalysis.reasons.length ? (
              ruleAnalysis.reasons.map((reason) => (
                <View key={reason} style={styles.reasonRow}>
                  <View style={styles.reasonDot} />
                  <ScamText tone="secondary" style={styles.reasonText}>
                    {reason}
                  </ScamText>
                </View>
              ))
            ) : (
              <ScamText tone="secondary">
                No common indicators matched. Stay cautious and verify unexpected requests through
                official channels.
              </ScamText>
            )}
          </SurfaceCard>

          <SurfaceCard style={styles.disclaimer}>
            <ScamText tone="secondary" variant="small">
              This is a local rule-based demo. It can miss scams or flag legitimate messages; it
              cannot guarantee safety.
            </ScamText>
          </SurfaceCard>
        </>
      ) : textEngineAnalysis ? (
        <>
          <SurfaceCard style={styles.scoreCard}>
            <ScamText tone="secondary" variant="label">
              TEXT ENGINE MODEL CLASS {textEngineAnalysis.modelLabel}
            </ScamText>
            <ScamText variant="sectionTitle" style={styles.category}>
              {TEXT_ENGINE_MODEL_LABELS[textEngineAnalysis.modelLabel]}
            </ScamText>
            <ScamText tone="secondary" style={styles.summary}>
              This is the model’s class prediction only. It does not provide a risk score or
              phrase-level evidence.
            </ScamText>
            <ScamText tone="secondary" variant="small">
              {textEngineAnalysis.containsUrls
                ? 'This message contains a URL; URL analysis was not executed.'
                : 'URL analysis was not executed.'}
            </ScamText>
          </SurfaceCard>
          <SurfaceCard style={styles.disclaimer}>
            <ScamText tone="secondary" variant="small">
              A model class is not a guarantee that a message is safe or a scam. Verify unexpected
              requests independently.
            </ScamText>
          </SurfaceCard>
        </>
      ) : null}

      <ActionButton
        label="See what we found"
        onPress={() =>
          router.push({
            pathname: '/detail',
            params: resolvedAssessmentId
              ? { assessmentId: resolvedAssessmentId }
              : { message },
          })
        }
      />
      <ActionButton
        label="What should I do?"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/actions',
            params: resolvedAssessmentId
              ? { assessmentId: resolvedAssessmentId }
              : { message },
          })
        }
      />
    </ScamScreen>
  );
}

const styles = StyleSheet.create({
  backButton: {
    alignSelf: 'flex-start',
  },
  scoreCard: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  scoreCircle: {
    width: 116,
    height: 116,
    borderRadius: 58,
    borderWidth: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  riskBadge: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  category: {
    textAlign: 'center',
  },
  summary: {
    textAlign: 'center',
  },
  riskLevels: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  riskLevel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
  },
  riskLevelText: {
    fontWeight: '700',
  },
  reasonsCard: {
    gap: Spacing.two,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  reasonDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 7,
    backgroundColor: Colors.light.primary,
  },
  reasonText: {
    flex: 1,
  },
  disclaimer: {
    padding: Spacing.two,
    backgroundColor: Colors.light.chip,
  },
});
