import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SymbolView } from 'expo-symbols';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  ActionButton,
  ScamScreen,
  ScamText,
  SurfaceCard,
} from '@/components/scamshield-ui';
import { Colors, Spacing } from '@/constants/theme';
import { openExternalUrl } from '@/utils/open-external-url';
import { SmsMonitoringCard } from '@/components/sms-monitoring-card';

const scamCategories = ['Digital arrest', 'Fake KYC', 'Courier parcel', 'UPI request'];

const shortcuts = [
  {
    label: 'Paste text',
    mode: 'text',
    symbol: { ios: 'doc.text', android: 'text_snippet', web: 'text_snippet' },
    paste: true,
  },
  {
    label: 'Screenshot',
    mode: 'screenshot',
    symbol: { ios: 'photo', android: 'image', web: 'image' },
  },
  {
    label: 'Voice note',
    mode: 'voice',
    symbol: { ios: 'waveform', android: 'mic', web: 'mic' },
  },
] as const;

function openScan(mode: string) {
  router.push({
    pathname: '/explore',
    params: { mode },
  });
}

async function openShortcut(shortcut: (typeof shortcuts)[number]) {
  if ('paste' in shortcut && shortcut.paste) {
    try {
      const clipboardText = await Clipboard.getStringAsync();
      if (!clipboardText.trim()) {
        Alert.alert('Clipboard is empty', 'Copy a message first, then try pasting it here.');
        return;
      }
      router.push({
        pathname: '/explore',
        params: { mode: 'text', message: clipboardText },
      });
    } catch (error) {
      const details = error instanceof Error ? ` ${error.message}` : '';
      Alert.alert('Could not access clipboard', `Open Scan and paste the message manually.${details}`);
    }
    return;
  }
  openScan(shortcut.mode);
}

export default function HomeScreen() {
  return (
    <ScamScreen withTabBar contentStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <ScamText tone="secondary" variant="small">
            Namaste
          </ScamText>
          <ScamText variant="screenTitle">Stay safe today</ScamText>
        </View>
        <View style={styles.brandMark}>
          <SymbolView
            name={{
              ios: 'checkmark.shield.fill',
              android: 'verified_user',
              web: 'verified_user',
            }}
            tintColor={Colors.light.onPrimary}
            size={24}
          />
        </View>
      </View>

      <SurfaceCard style={styles.heroCard}>
        <ScamText tone="muted" variant="small" style={styles.eyebrow}>
          BEFORE YOU PAY OR REPLY
        </ScamText>
        <ScamText tone="onPrimary" variant="sectionTitle" style={styles.heroTitle}>
          Got a message that feels wrong? Check it first.
        </ScamText>
        <ActionButton
          label="Check a message"
          variant="light"
          onPress={() => openScan('text')}
        />
      </SurfaceCard>

      <View style={styles.shortcutRow}>
        {shortcuts.map((shortcut) => (
          <Pressable
            key={shortcut.label}
            accessibilityRole="button"
            accessibilityLabel={shortcut.label}
            onPress={() => void openShortcut(shortcut)}
            style={({ pressed }) => [styles.shortcutCard, pressed && styles.pressed]}>
            <SymbolView name={shortcut.symbol} tintColor={Colors.light.primary} size={22} />
            <ScamText variant="small" style={styles.shortcutLabel}>
              {shortcut.label}
            </ScamText>
          </Pressable>
        ))}
      </View>

      {Platform.OS === 'android' ? <SmsMonitoringCard /> : null}

      <View style={styles.section}>
        <ScamText variant="sectionTitle">Common scams in India</ScamText>
        <View style={styles.chipList}>
          {scamCategories.map((category) => (
            <View key={category} style={styles.chip}>
              <ScamText tone="primary" variant="small" style={styles.chipText}>
                {category}
              </ScamText>
            </View>
          ))}
        </View>
      </View>

      <SurfaceCard style={styles.helplineCard}>
        <View style={styles.helplineCopy}>
          <ScamText tone="danger" variant="large">
            1930
          </ScamText>
          <ScamText tone="secondary" variant="small">
            National Cyber Crime Helpline. Already lost money? Call at once.
          </ScamText>
        </View>
        <ActionButton
          label="Call 1930"
          variant="danger"
          onPress={() => void openExternalUrl('tel:1930', 'the 1930 cybercrime helpline')}
        />
      </SurfaceCard>
    </ScamScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  heroCard: {
    backgroundColor: Colors.light.primary,
    padding: 22,
    gap: Spacing.two,
  },
  eyebrow: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    marginBottom: Spacing.two,
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: 10,
  },
  shortcutCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 74,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
  },
  shortcutLabel: {
    fontWeight: '700',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.76,
  },
  section: {
    gap: 10,
    marginTop: 2,
  },
  chipList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: Colors.light.chip,
  },
  chipText: {
    fontWeight: '700',
  },
  helplineCard: {
    gap: Spacing.three,
  },
  helplineCopy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
