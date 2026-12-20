import { Alert, Linking } from 'react-native';

export async function openExternalUrl(url: string, purpose: string) {
  try {
    await Linking.openURL(url);
  } catch (error) {
    const details = error instanceof Error ? ` ${error.message}` : '';
    Alert.alert('Unable to open link', `Please open ${purpose} manually.${details}`);
  }
}
