import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import {
  ActionButton,
  ChoiceChip,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { Colors, Spacing } from '@/constants/theme';
import { getRouteParam } from '@/features/analysis/route-params';
import {
  getTextEngineErrorMessage,
  textEngineAnalysisProvider,
} from '@/features/analysis/text-engine-provider';
import { createAndSaveManualAssessment } from '@/features/sms-detection/manual-assessment';
import { HOME_ROUTE } from '@/utils/routes';

const MAX_MESSAGE_LENGTH = 5000;
const MIN_MESSAGE_LENGTH = 10;

type ScanMode = 'text' | 'screenshot' | 'voice';

function isScanMode(value: string): value is ScanMode {
  return value === 'text' || value === 'screenshot' || value === 'voice';
}

export default function ScanScreen() {
  const params = useLocalSearchParams<{
    mode?: string | string[];
    message?: string | string[];
  }>();
  const requestedMode = getRouteParam(params.mode);
  const [mode, setMode] = useState<ScanMode>(
    isScanMode(requestedMode) ? requestedMode : 'text',
  );
  const [message, setMessage] = useState(
    getRouteParam(params.message).slice(0, MAX_MESSAGE_LENGTH),
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [analysisError, setAnalysisError] = useState('');

  const pasteFromClipboard = useCallback(async () => {
    try {
      const clipboardText = await Clipboard.getStringAsync();
      if (!clipboardText.trim()) {
        Alert.alert('Clipboard is empty', 'Copy a message first, then try pasting it here.');
        return;
      }
      setMessage((current) => {
        const separator = current && !current.endsWith('\n') ? '\n' : '';
        return `${current}${separator}${clipboardText}`.slice(0, MAX_MESSAGE_LENGTH);
      });
      setValidationError('');
    } catch (error) {
      const details = error instanceof Error ? ` ${error.message}` : '';
      Alert.alert('Could not access clipboard', `Paste the message into the text box manually.${details}`);
    }
  }, []);

  const analyse = async () => {
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < MIN_MESSAGE_LENGTH) {
      setValidationError(`Enter at least ${MIN_MESSAGE_LENGTH} characters to analyse.`);
      return;
    }
    if (mode !== 'text') {
      return;
    }

    setValidationError('');
    setAnalysisError('');
    setIsAnalyzing(true);
    try {
      const assessment = await createAndSaveManualAssessment(
        trimmedMessage,
        undefined,
        textEngineAnalysisProvider,
      );
      router.push({ pathname: '/result', params: { assessmentId: assessment.assessmentId } });
    } catch (error) {
      console.error('Could not analyze and save the manual message assessment.', error);
      setAnalysisError(getTextEngineErrorMessage(error));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const clearMessage = () => {
    setMessage('');
    setValidationError('');
  };

  return (
    <ScamScreen withTabBar contentStyle={styles.content}>
      <View style={styles.header}>
        <ActionButton
          label="Back"
          variant="secondary"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace(HOME_ROUTE)
          }
          style={styles.backButton}
        />
        <ScamText variant="screenTitle">Check a message</ScamText>
        <ScamText tone="secondary">
          Paste the message, or choose another input type.
        </ScamText>
      </View>

      <View style={styles.modeSelector}>
        <ChoiceChip label="Text" selected={mode === 'text'} onPress={() => setMode('text')} />
        <ChoiceChip
          label="Screenshot"
          selected={mode === 'screenshot'}
          onPress={() => setMode('screenshot')}
        />
        <ChoiceChip label="Voice" selected={mode === 'voice'} onPress={() => setMode('voice')} />
      </View>

      {mode === 'text' ? (
        <>
          <SurfaceCard style={styles.inputCard}>
            <TextInput
              accessibilityLabel="Message to check"
              multiline
              maxLength={MAX_MESSAGE_LENGTH}
              onChangeText={(text) => {
                setMessage(text);
                setValidationError('');
              }}
              placeholder="Paste or type the message you want to check…"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.messageInput}
              textAlignVertical="top"
              value={message}
            />
            <ScamText tone="secondary" variant="small" style={styles.characterCount}>
              {message.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}
            </ScamText>
          </SurfaceCard>

          <View style={styles.actionRow}>
            <ActionButton label="Paste from clipboard" variant="secondary" onPress={() => void pasteFromClipboard()} style={styles.flexButton} />
            <ActionButton
              label="Clear"
              variant="secondary"
              onPress={clearMessage}
              disabled={!message}
              style={styles.clearButton}
            />
          </View>
          {validationError ? (
            <ScamText tone="danger" variant="small">
              {validationError}
            </ScamText>
          ) : null}
          {analysisError ? (
            <ScamText tone="danger" variant="small">
              {analysisError}
            </ScamText>
          ) : null}
          <ActionButton
            label="Analyse message"
            loading={isAnalyzing}
            loadingLabel="Analyzing message…"
            onPress={() => void analyse()}
          />
        </>
      ) : (
        <SurfaceCard style={styles.comingSoonCard}>
          <ScamText variant="sectionTitle">
            {mode === 'screenshot' ? 'Screenshot checking' : 'Voice message checking'}
          </ScamText>
          <ScamText tone="secondary">
            Coming soon. For this MVP, text-message analysis is available now.
          </ScamText>
          <ActionButton label="Use text instead" onPress={() => setMode('text')} />
        </SurfaceCard>
      )}

      <SurfaceCard style={styles.disclaimer}>
        <ScamText tone="secondary" variant="small">
          Manual text scans use the Text Engine’s model class prediction. Incoming SMS alerts still
          use local demo rules. Neither can guarantee that a message is safe or a scam.
        </ScamText>
      </SurfaceCard>
    </ScamScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.two,
  },
  backButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingVertical: Spacing.one,
  },
  modeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    padding: Spacing.one,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundSelected,
  },
  inputCard: {
    padding: Spacing.two,
    borderWidth: 2,
    borderColor: Colors.light.primary,
  },
  messageInput: {
    minHeight: 220,
    maxHeight: 420,
    padding: Spacing.two,
    color: Colors.light.text,
    fontSize: 16,
    lineHeight: 25,
  },
  characterCount: {
    alignSelf: 'flex-end',
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.one,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'stretch',
  },
  flexButton: {
    flex: 1,
  },
  clearButton: {
    minWidth: 88,
  },
  comingSoonCard: {
    gap: Spacing.three,
  },
  disclaimer: {
    padding: Spacing.two,
    backgroundColor: Colors.light.chip,
  },
});
