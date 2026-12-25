import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Text, View, StyleSheet } from 'react-native';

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
import type { AnalysisFinding } from '@/features/analysis/types';
import { useSmsAssessment } from '@/features/sms-detection/use-sms-assessment';

type MessagePart = {
  text: string;
  highlighted: boolean;
};

function splitHighlightedMessage(message: string, findings: AnalysisFinding[]): MessagePart[] {
  const lowerMessage = message.toLowerCase();
  const ranges = findings
    .map((finding) => {
      const start = lowerMessage.indexOf(finding.phrase.toLowerCase());
      return start < 0 ? undefined : { start, end: start + finding.phrase.length };
    })
    .filter((range): range is { start: number; end: number } => Boolean(range))
    .sort((left, right) => left.start - right.start || right.end - left.end);

  const parts: MessagePart[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    if (range.start > cursor) {
      parts.push({ text: message.slice(cursor, range.start), highlighted: false });
    }
    parts.push({ text: message.slice(range.start, range.end), highlighted: true });
    cursor = range.end;
  }
  if (cursor < message.length) {
    parts.push({ text: message.slice(cursor), highlighted: false });
  }
  return parts.length ? parts : [{ text: message, highlighted: false }];
}

export default function DetailScreen() {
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
  const messageParts = useMemo(
    () =>
      ruleAnalysis
        ? splitHighlightedMessage(message, ruleAnalysis.findings)
        : message
          ? [{ text: message, highlighted: false }]
          : [],
    [message, ruleAnalysis],
  );

  if ((assessmentId || messageParam) && storedAssessment.status !== 'loaded') {
    return <SmsAssessmentStatus state={storedAssessment} />;
  }

  if (!message || !analysis) {
    return (
      <ScamScreen>
        <ScamText variant="screenTitle">No message to review</ScamText>
        <ActionButton label="Go to Scan" onPress={() => router.replace('/explore')} />
      </ScamScreen>
    );
  }

  return (
    <ScamScreen>
      <ActionButton
        label="Back to result"
        variant="secondary"
        onPress={() =>
          router.canGoBack()
            ? router.back()
            : router.replace({
                pathname: '/result',
                params: resolvedAssessmentId
                  ? { assessmentId: resolvedAssessmentId }
                  : { message },
              })
        }
        style={styles.backButton}
      />
      <ScamText variant="screenTitle">What we found</ScamText>

      <SurfaceCard style={styles.messageCard}>
        <Text
          accessibilityLabel={
            ruleAnalysis
              ? 'Original message with suspicious phrases highlighted'
              : 'Original message'
          }
          style={styles.originalMessage}>
          {messageParts.map((part, index) =>
            part.highlighted ? (
              <Text key={`${part.text}-${index}`} style={styles.highlight}>
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>
        <ScamText tone="secondary" variant="small">
          {ruleAnalysis
            ? 'Highlighted phrases were matched by local demo rules.'
            : 'The Text Engine returns a class prediction, not phrase-level evidence.'}
        </ScamText>
      </SurfaceCard>

      <ScamText variant="sectionTitle">Warning signs</ScamText>
      {ruleAnalysis?.findings.length ? (
        ruleAnalysis.findings.map((finding) => (
          <SurfaceCard key={finding.id} style={styles.findingCard}>
            <ScamText tone="danger" variant="label">
              {finding.title}
            </ScamText>
            <View style={styles.phraseBadge}>
              <ScamText tone="danger" variant="small" style={styles.phraseText}>
                “{finding.phrase}”
              </ScamText>
            </View>
            <ScamText tone="secondary" variant="small">
              {finding.explanation}
            </ScamText>
          </SurfaceCard>
        ))
      ) : textEngineAnalysis ? (
        <SurfaceCard>
          <ScamText variant="label">
            Model class {textEngineAnalysis.modelLabel}:&nbsp;
            {TEXT_ENGINE_MODEL_LABELS[textEngineAnalysis.modelLabel]}
          </ScamText>
          <ScamText tone="secondary">
            The Text Engine does not return specific warning phrases or findings.
          </ScamText>
          <ScamText tone="secondary" variant="small">
            {textEngineAnalysis.containsUrls
              ? 'A URL was detected, but URL analysis was not executed.'
              : 'URL analysis was not executed.'}
          </ScamText>
        </SurfaceCard>
      ) : (
        <SurfaceCard>
          <ScamText tone="secondary">
            No specific warning phrases matched. This does not prove that the message is safe.
          </ScamText>
        </SurfaceCard>
      )}

      <ActionButton
        label="What should I do?"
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
  messageCard: {
    gap: Spacing.two,
  },
  originalMessage: {
    color: Colors.light.text,
    fontSize: 16,
    lineHeight: 27,
  },
  highlight: {
    color: '#8C1D18',
    backgroundColor: '#F8DAD7',
    fontWeight: '800',
    borderRadius: 5,
  },
  findingCard: {
    gap: Spacing.two,
  },
  phraseBadge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    backgroundColor: '#F8DAD7',
  },
  phraseText: {
    fontWeight: '700',
  },
});
