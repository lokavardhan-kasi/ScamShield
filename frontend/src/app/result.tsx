import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ActionButton,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { Colors, Spacing } from '@/constants/theme';
import { analyzeMessage } from '@/features/analysis/rule-based-analyzer';
import { getRouteParam } from '@/features/analysis/route-params';
import type { RiskLevel } from '@/features/analysis/types';

const riskColors: Record<RiskLevel, string> = {
  Low: '#25734B',
  Medium: '#9A5A00',
  High: Colors.light.danger,
};

export default function ResultScreen() {
  const params = useLocalSearchParams<{ message?: string | string[] }>();
  const message = getRouteParam(params.message);
  const analysis = useMemo(() => analyzeMessage(message), [message]);
  const riskColor = riskColors[analysis.riskLevel];

  if (!message) {
    return (
      <ScamScreen>
        <ScamText variant="screenTitle">No message to analyse</ScamText>
        <ScamText tone="secondary">Return to Scan and enter a message first.</ScamText>
        <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
      </ScamScreen>
    );
  }

  return (
    <ScamScreen>
      <ActionButton
        label="Back to message"
        variant="secondary"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))}
        style={styles.backButton}
      />

      <SurfaceCard style={styles.scoreCard}>
        <View style={[styles.scoreCircle, { borderColor: riskColor }]}>
          <ScamText variant="large" style={{ color: riskColor }}>
            {analysis.score}
          </ScamText>
          <ScamText tone="secondary" variant="small">
            / 100
          </ScamText>
        </View>
        <View style={[styles.riskBadge, { backgroundColor: riskColor }]}>
          <ScamText tone="onPrimary" variant="label">
            {analysis.riskLevel.toUpperCase()} RISK
          </ScamText>
        </View>
        <ScamText variant="sectionTitle" style={styles.category}>
          {analysis.category}
        </ScamText>
        <ScamText tone="secondary" style={styles.summary}>
          {analysis.summary}
        </ScamText>
      </SurfaceCard>

      <View style={styles.riskLevels}>
        {(['Low', 'Medium', 'High'] as const).map((level) => {
          const selected = analysis.riskLevel === level;
          return (
            <View
              key={level}
              style={[
                styles.riskLevel,
                {
                  backgroundColor: selected ? riskColors[level] : Colors.light.backgroundSelected,
                  borderColor: selected ? riskColors[level] : Colors.light.backgroundSelected,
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
        {analysis.reasons.length ? (
          analysis.reasons.map((reason) => (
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
          This is a local rule-based demo, not an AI service. It can miss scams or flag legitimate
          messages; it cannot guarantee safety.
        </ScamText>
      </SurfaceCard>

      <ActionButton
        label="See what we found"
        onPress={() => router.push({ pathname: '/detail', params: { message } })}
      />
      <ActionButton
        label="What should I do?"
        variant="secondary"
        onPress={() => router.push({ pathname: '/actions', params: { message } })}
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
