import { Image } from 'expo-image';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { STATIC, useColors } from '@/lib/palette';

// Matches web PostCard.tsx `Avatar` and friends/page.tsx `Avatar` exactly.
// Props intentionally identical to both web variants (url/name/size).

export interface AvatarProps {
  url?:   string | null;
  name?:  string | null;
  size?:  number;
  style?: ViewStyle;
}

export function Avatar({ url, name, size = 40, style }: AvatarProps) {
  const T = useColors();
  const r = size / 2;
  const initials = (name ?? '?')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View style={[{ width: size, height: size, borderRadius: r, flexShrink: 0 }, style]}>
      <View style={{ flex: 1, borderRadius: r, overflow: 'hidden' }}>
        {url ? (
          <Image
            source={{ uri: url }}
            // Fill the wrapper, don't restate `size`: a caller-passed border
            // (e.g. the park page's overlapping mutuals row) shrinks the
            // content box, and a fixed-size image overflows it off-center.
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={[st.fallback, { borderRadius: r, backgroundColor: T.primary }]}>
            {/* 13pt floor for legibility, except on the small stacked faces
                (under 30pt), where two letters at 13pt overflow the circle. */}
            <Text maxFontSizeMultiplier={1} style={[st.initials, { fontSize: size < 30 ? Math.round(size * 0.4) : Math.max(13, size * 0.33) }]}>{initials}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  fallback: {
    flex: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  initials: { fontWeight: '800', color: STATIC.onPrimary, letterSpacing: 0.5 },
});
