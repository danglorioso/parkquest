import { View } from 'react-native';
import { STATIC } from '@/lib/palette';

// The tab bar's Search circle is a tab only so iOS draws it. Tapping it opens
// the search overlay on the current page instead (see SearchButton in
// app/(tabs)/_layout.tsx), so this screen is never meant to be seen. If it's
// selected another way, such as with VoiceOver, the layout opens the overlay
// and goes straight back to the previous tab.
export default function SearchTab() {
  return <View style={{ flex: 1, backgroundColor: STATIC.bg }} />;
}
