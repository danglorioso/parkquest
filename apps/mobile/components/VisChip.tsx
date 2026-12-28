import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C } from '@/lib/palette';

// Matches web `VisibilityChip` component in journal/detail pages.
// visibility: 'public' | 'friends' | 'private' — null/undefined = private fallback.

export interface VisChipProps {
  visibility?: string | null;
}

type VisConfig = { icon: keyof typeof Ionicons.glyphMap; label: string };

const VIS: Record<string, VisConfig> = {
  public:  { icon: 'globe-outline',  label: 'PUBLIC'  },
  friends: { icon: 'people-outline', label: 'FRIENDS' },
  private: { icon: 'lock-closed-outline', label: 'PRIVATE' },
};

export function VisChip({ visibility }: VisChipProps) {
  const cfg = VIS[visibility ?? 'private'] ?? VIS.private;
  return (
    <View style={s.chip}>
      <Ionicons name={cfg.icon} size={10} color={C.inkMute} />
      <Text style={s.label}>{cfg.label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.surfaceAlt, borderRadius: 100,
    paddingHorizontal: 9, paddingVertical: 4,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  label: {
    fontSize: 13, fontWeight: '700', color: C.inkMute,
    letterSpacing: 0.8, fontVariant: ['tabular-nums'],
  },
});
