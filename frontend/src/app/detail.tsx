import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Text, View, StyleSheet } from 'react-native';

import {
  ActionButton,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { Colors, Spacing } from '@/constants/theme';
import { analyzeMessage } from '@/features/analysis/rule-based-analyzer';
import { getRouteParam } from '@/features/analysis/route-params';
import type { AnalysisFinding } from '@/features/analysis/types';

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
  const params = useLocalSearchParams<{ message?: string | string[] }>();
  const message = getRouteParam(params.message);
  const analysis = useMemo(() => analyzeMessage(message), [message]);
  const messageParts = useMemo(
    () => splitHighlightedMessage(message, analysis.findings),
    [message, analysis.findings],
  );

  if (!message) {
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
            : router.replace({ pathname: '/result', params: { message } })
        }
        style={styles.backButton}
      />
      <ScamText variant="screenTitle">What we found</ScamText>

      <SurfaceCard style={styles.messageCard}>
        <Text accessibilityLabel="Original message with suspicious phrases highlighted" style={styles.originalMessage}>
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
          Highlighted phrases were matched by local demo rules.
        </ScamText>
      </SurfaceCard>

      <ScamText variant="sectionTitle">Warning signs</ScamText>
      {analysis.findings.length ? (
        analysis.findings.map((finding) => (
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
      ) : (
        <SurfaceCard>
          <ScamText tone="secondary">
            No specific warning phrases matched. This does not prove that the message is safe.
          </ScamText>
        </SurfaceCard>
      )}

      <ActionButton
        label="What should I do?"
        onPress={() => router.push({ pathname: '/actions', params: { message } })}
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
