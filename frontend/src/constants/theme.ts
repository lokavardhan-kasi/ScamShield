/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#12261D',
    background: '#F4F5F2',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E3EFE7',
    textSecondary: '#4A5A51',
    primary: '#0F3D2E',
    onPrimary: '#FFFFFF',
    primaryMuted: '#A9D6BC',
    chip: '#E3EFE7',
    danger: '#B3261E',
  },
  dark: {
    text: '#F2F6F3',
    background: '#101B15',
    backgroundElement: '#18271F',
    backgroundSelected: '#243B2D',
    textSecondary: '#B6C5BB',
    primary: '#0F3D2E',
    onPrimary: '#FFFFFF',
    primaryMuted: '#A9D6BC',
    chip: '#22392B',
    danger: '#F2A39C',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
