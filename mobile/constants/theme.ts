import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#111827',
    background: '#f8fafc',
    tint: '#6d4aff',
    icon: '#6b7280',
    tabIconDefault: '#6b7280',
    tabIconSelected: '#6d4aff',
  },
  dark: {
    text: '#f3f4f6',
    background: '#07070b',
    tint: '#a990ff',
    icon: '#9ca3af',
    tabIconDefault: '#9ca3af',
    tabIconSelected: '#ffffff',
  },
};

export const AppTheme = {
  dark: {
    bg: '#07070b',
    surface: '#10101a',
    surfaceRaised: '#111320',
    border: '#282b44',
    borderSoft: '#24263a',
    text: '#f3f4f6',
    textMuted: '#a3a6c2',
    textSubtle: '#7f84a5',
    primary: '#a990ff',
    danger: '#ff7b92',
    success: '#3dd68c',
  },
  spacing: {
    xs: 6,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    pill: 999,
  },
  type: {
    h1: 28,
    h2: 22,
    body: 14,
    small: 12,
    micro: 11,
  },
} as const;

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
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
