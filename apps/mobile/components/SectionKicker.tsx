import { StyleSheet, TextStyle } from 'react-native';
import { Text } from '@/components/Text';
import { STATIC } from '@/lib/palette';

// Mono uppercase section label — matches web `<SectionKicker>` used throughout.

export interface SectionKickerProps {
  children: string;
  style?:   TextStyle;
}

export function SectionKicker({ children, style }: SectionKickerProps) {
  return <Text style={[s.kicker, style]}>{children.toUpperCase()}</Text>;
}

const s = StyleSheet.create({
  kicker: {
    fontSize: 13,
    fontWeight: '700',
    color: STATIC.inkMute,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
});
