import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { useColors } from '@/lib/palette';
import { SECTIONS, isSection, type AdminSection } from '@/components/admin/AdminNav';

// The web admin's sidebar as a native dropdown menu: the admin sections in the
// same order, with a checkmark on the open one. Picking one swaps the admin
// screen's section in place (see components/admin/AdminNav.tsx).
export function AdminMenu({ value, onChange }: { value: AdminSection; onChange: (s: AdminSection) => void }) {
  const T = useColors();

  return (
    <MenuView
      onPressAction={({ nativeEvent }) => {
        if (isSection(nativeEvent.event)) onChange(nativeEvent.event);
      }}
      actions={SECTIONS.map(item => ({
        id: item.key,
        title: item.label,
        image: item.icon,
        // Explicit imageColor — the menu lib's new-arch bridge tints unset
        // icons transparent (see the same note on the parks-tab view toggle).
        imageColor: T.primary,
        state: value === item.key ? 'on' : 'off',
      }))}
    >
      <TouchableOpacity
        accessibilityRole="button" accessibilityLabel="Admin sections"
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="menu-outline" size={22} color={T.primary} />
      </TouchableOpacity>
    </MenuView>
  );
}
