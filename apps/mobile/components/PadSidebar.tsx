import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DeviceEventEmitter, Pressable, ScrollView, StyleSheet, View, useColorScheme,
  type ColorValue, type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { Text } from '@/components/Text';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { MenuView } from '@react-native-menu/menu';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Avatar } from '@/components/Avatar';
import { LineIcon, type LineIconName } from '@/components/LineIcon';
import { useUnreadCount } from '@/components/NotificationCenter';
import { GlassView, liquidGlassAvailable } from '@/lib/glass';
import { STATIC, usePalette, useColors } from '@/lib/palette';
import { theme } from '@/lib/theme';
import { hasDrafts, onDraftsChanged } from '@/lib/drafts';
import { refreshSidebarCounts, useSidebarCounts } from '@/lib/sidebarCounts';
import { openYouMenuItem, youMenuActions, youMenuHint } from '@/lib/youMenu';
import { RAIL_W, SIDEBAR_HEADER_H, SIDEBAR_HEADER_TOP, SIDEBAR_INSET, SIDEBAR_W, usePadSidebar } from '@/lib/tabBar';

// The iPad sidebar (v2.1 redesign; parkquest-design-details.md, Dan, Dec 11):
// a floating Liquid Glass panel on the left in place of the tab bar, with the
// logo and bell, Search, the orange Log a visit, Explore / Map / Feed / You,
// a Your passport group (Journal and Badges with counts), and you with the
// settings gear at the bottom. Narrow windows get it as an icon rail.
// It's the tab bar of the iPad's JavaScript tab navigator
// (app/(tabs)/_layout.tsx): Apple's own sidebar can't hold any of this.

const TABS: { name: string; label: string; icon: LineIconName }[] = [
  { name: 'parks', label: 'Explore', icon: 'compass' },
  { name: 'map', label: 'Map', icon: 'map' },
  { name: 'feed', label: 'Feed', icon: 'feed' },
  { name: 'profile', label: 'You', icon: 'user' },
];

// A second tap on the selected tab, at the first screen of its stack: the
// page scrolls to the top (and Feed refreshes, Map goes home), as on iPhone.
const RETAP_EVENTS: Record<string, string> = {
  parks: 'parksTabPress',
  feed: 'feedTabPress',
  map: 'mapTabPress',
  profile: 'profileTabPress',
};

const RADIUS = 26;

// Large text: the panel stays its width, so its text grows to twice its size
// at most, each row grows with it, and the places scroll when they don't fit
// between Log a visit and you at the bottom. The wordmark hardly grows: it's a
// logo, on a line that sits level with the page's own heading.
const MAX_ROW = 2;
const MAX_SMALL = 1.6;
const MAX_LOGO = 1.15;

export function PadSidebar({ state, navigation, feedCount }: BottomTabBarProps & { feedCount: number }) {
  const mode = usePadSidebar() ?? 'full';
  const rail = mode === 'rail';
  const insets = useSafeAreaInsets();
  const C = useColors();
  const { paletteId } = usePalette();
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const counts = useSidebarCounts(() => getTokenRef.current());
  const unread = useUnreadCount();
  const selected = state.routes[state.index]?.name;
  const menuInk = useColorScheme() === 'dark' ? '#FFFBF1' : '#26231C';
  const isAdmin = user?.publicMetadata?.role === 'admin';
  const tint = theme.primaryText[paletteId];

  // Counts can change on any page (a visit logged, a badge earned).
  useEffect(() => { refreshSidebarCounts(); }, [state.index]);

  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => {
    hasDrafts().then(setHasDraft);
    return onDraftsChanged(() => { hasDrafts().then(setHasDraft); });
  }, []);

  const goTab = (name: string) => {
    const route = state.routes.find(r => r.name === name);
    if (!route) return;
    Haptics.selectionAsync();
    const focused = selected === name;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (event.defaultPrevented) return;
    if (!focused) {
      navigation.navigate(route.name, route.params);
      return;
    }
    // Already here: a pushed screen pops back to the first one (the stack
    // does that on tabPress); at the first screen, the page handles it.
    const nested = route.state as { index?: number } | undefined;
    if ((nested?.index ?? 0) === 0 && RETAP_EVENTS[name]) DeviceEventEmitter.emit(RETAP_EVENTS[name]);
  };

  const openYouTab = (tab: 'journal' | 'badges') => {
    Haptics.selectionAsync();
    router.navigate({ pathname: '/profile', params: { tab, at: String(Date.now()) } } as never);
  };
  const openSearch = () => {
    Haptics.selectionAsync();
    DeviceEventEmitter.emit('openSearch');
  };
  const logVisit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/(modals)/log-visit');
  };
  const openNotifications = () => router.push('/notifications' as never);
  const openSettings = () => router.push('/settings' as never);

  const name = counts.name || user?.fullName || counts.username || user?.username || 'You';
  const handle = counts.username ?? user?.username ?? null;
  const avatarUrl = counts.avatarUrl ?? user?.imageUrl ?? null;
  const badges = counts.badgesEarned != null && counts.badgesTotal
    ? `${counts.badgesEarned}/${counts.badgesTotal}`
    : undefined;

  const width = rail ? RAIL_W : SIDEBAR_W;
  const top = insets.top + SIDEBAR_INSET;
  const bottom = Math.max(insets.bottom, SIDEBAR_INSET);

  return (
    <View style={[styles.wrap, { top, bottom, left: insets.left + SIDEBAR_INSET, width }]}>
      {GlassView && liquidGlassAvailable ? (
        <GlassView style={[StyleSheet.absoluteFill, { borderRadius: RADIUS }]} glassEffectStyle="regular" />
      ) : (
        <View style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, backgroundColor: C.surface }]} />
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderColor: C.hairline }]} />

      <View style={[styles.column, rail && styles.columnRail]}>
        {/* Logo and bell */}
        <View style={[styles.header, rail && styles.headerRail]}>
          <Pressable onPress={() => goTab('parks')} accessibilityRole="button" accessibilityLabel="ParkQuest, Explore" hitSlop={6}>
            <Logo color={tint} rail={rail} ink={C.ink} />
          </Pressable>
          <Press
            onPress={openNotifications}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
            style={styles.bell}
            pressedStyle={{ backgroundColor: C.hairlineSoft }}
          >
            <Ionicons name="notifications-outline" size={21} color={C.inkSoft} />
            {unread > 0 && <View style={[styles.bellDot, { borderColor: STATIC.surface }]} />}
          </Press>
        </View>

        {/* Search: the same overlay as the iPhone's Search circle. */}
        <Press
          onPress={openSearch}
          accessibilityRole="search"
          accessibilityLabel="Search"
          style={[styles.search, rail && styles.squareButton, { backgroundColor: C.hairlineSoft }]}
          pressedStyle={{ backgroundColor: C.hairline }}
        >
          <LineIcon name="search" size={18} strokeWidth={2} color={C.inkMute} />
          {!rail && <Text style={[styles.searchText, { color: C.inkMute }]} numberOfLines={1} maxFontSizeMultiplier={MAX_ROW}>Search</Text>}
        </Press>

        {/* Log a visit: orange, as on iPhone and the web. */}
        <Pressable onPress={logVisit} accessibilityRole="button" accessibilityLabel={hasDraft ? 'Log a visit — draft saved' : 'Log a visit'}>
          {({ pressed }) => (
            <View>
              <LinearGradient
                colors={['#D97A47', '#C2602F']}
                style={[styles.log, rail && styles.squareButton, pressed && { transform: [{ scale: 0.97 }] }]}
              >
                <LineIcon name="plus" size={rail ? 22 : 18} strokeWidth={2.5} color="#FFFBF1" />
                {!rail && <Text style={styles.logText} numberOfLines={1} maxFontSizeMultiplier={1.8}>Log a visit</Text>}
              </LinearGradient>
              {hasDraft && <View style={[styles.draftDot, { borderColor: STATIC.surface }]} />}
            </View>
          )}
        </Pressable>

        <ScrollView
          style={styles.places}
          contentContainerStyle={rail && styles.placesRail}
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}
        >
        <View style={styles.tabs}>
          {TABS.map(t => (
            <Row
              key={t.name}
              label={t.label}
              rail={rail}
              big
              selected={selected === t.name}
              count={t.name === 'feed' && feedCount > 0 ? (feedCount > 99 ? '99+' : String(feedCount)) : undefined}
              onPress={() => goTab(t.name)}
              icon={color => <LineIcon name={t.icon} size={21} strokeWidth={selected === t.name ? 2.1 : 1.8} color={color} />}
            />
          ))}
        </View>

        {!rail ? (
          <Text style={[styles.groupLabel, { color: C.inkMute }]} maxFontSizeMultiplier={MAX_SMALL}>Your passport</Text>
        ) : (
          <View style={[styles.railRule, { backgroundColor: C.hairline }]} />
        )}
        <Row
          label="Journal"
          rail={rail}
          count={counts.journal ? String(counts.journal) : undefined}
          onPress={() => openYouTab('journal')}
          icon={color => <Ionicons name="document-text-outline" size={19} color={color} />}
        />
        <Row
          label="Badges"
          rail={rail}
          count={badges}
          onPress={() => openYouTab('badges')}
          icon={color => <Ionicons name="trophy-outline" size={19} color={color} />}
        />

        </ScrollView>

        {/* Admins: the admin dashboard, right above you (Dan, Dec 25). */}
        {isAdmin && (
          <Row
            label="Admin"
            rail={rail}
            onPress={() => { Haptics.selectionAsync(); router.push('/admin' as never); }}
            icon={color => <Ionicons name="shield-outline" size={19} color={color} />}
          />
        )}

        {/* You (a menu of your own places, as Explore's avatar is on
            iPhone, with Admin for admins) and the settings gear */}
        <View style={[styles.footer, rail && styles.footerRail]}>
          <MenuView
            title={user?.fullName ?? (handle ? `@${handle}` : undefined)}
            actions={youMenuActions(isAdmin, menuInk)}
            onPressAction={({ nativeEvent }) => openYouMenuItem(router, nativeEvent.event)}
            style={rail ? undefined : { flex: 1, minWidth: 0 }}
          >
            <View style={styles.me} accessible accessibilityRole="button" accessibilityLabel={`${name}, You`} accessibilityHint={youMenuHint(isAdmin)}>
              <Avatar url={avatarUrl} name={name} size={rail ? 34 : 38} />
              {!rail && (
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.meName, { color: C.ink }]} numberOfLines={1} maxFontSizeMultiplier={MAX_SMALL} adjustsFontSizeToFit minimumFontScale={0.65}>{name}</Text>
                  {handle ? <Text style={[styles.meHandle, { color: C.inkMute }]} numberOfLines={1} maxFontSizeMultiplier={MAX_SMALL} adjustsFontSizeToFit minimumFontScale={0.65}>@{handle}</Text> : null}
                </View>
              )}
            </View>
          </MenuView>
          <Press
            onPress={openSettings}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={styles.gear}
            pressedStyle={{ backgroundColor: C.hairlineSoft }}
          >
            <Ionicons name="settings-outline" size={21} color={C.inkSoft} />
          </Press>
        </View>
      </View>
    </View>
  );
}

function Row({ label, icon, count, selected = false, big = false, rail, onPress }: {
  label: string;
  icon: (color: ColorValue) => ReactNode;
  count?: string;
  selected?: boolean;
  big?: boolean;
  rail: boolean;
  onPress: () => void;
}) {
  const C = useColors();
  const { paletteId } = usePalette();
  const tint = theme.primaryText[paletteId];
  const color = selected ? tint : C.inkSoft;
  return (
    <Press
      onPress={onPress}
      // "tab" maps to no iOS trait, so VoiceOver wouldn't say it's a button.
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      style={[
        styles.row,
        big && styles.rowBig,
        rail && styles.rowRail,
        selected && { backgroundColor: C.hairlineSoft, borderColor: C.hairline },
      ]}
      pressedStyle={selected ? undefined : { backgroundColor: C.hairlineSoft }}
    >
      <View style={styles.rowIcon}>{icon(color)}</View>
      {!rail && (
        <Text
          style={[styles.rowLabel, big && styles.rowLabelBig, { color: selected ? tint : C.ink }, selected && styles.rowLabelSelected]}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_ROW}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {label}
        </Text>
      )}
      {count != null && (
        rail ? (
          <View style={[styles.railCount, { backgroundColor: C.inkMute }]}>
            <Text style={styles.railCountText} numberOfLines={1} maxFontSizeMultiplier={1}>{count.includes('/') ? count.split('/')[0] : count}</Text>
          </View>
        ) : (
          <Text style={[styles.count, { color: C.inkMute }]} maxFontSizeMultiplier={MAX_SMALL}>{count}</Text>
        )
      )}
    </Press>
  );
}

// A Pressable whose look lives on an inner View: NativeWind's Pressable
// wrapper drops layout (flexDirection) from function styles.
function Press({ style, pressedStyle, outerStyle, children, ...props }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  outerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Pressable {...props} style={outerStyle}>
      {({ pressed }) => <View style={[style, pressed && pressedStyle]}>{children}</View>}
    </Pressable>
  );
}

// The wordmark, or just its mountain in the rail.
function Logo({ color, ink, rail }: { color: ColorValue; ink: ColorValue; rail: boolean }) {
  return (
    <View style={styles.logo}>
      <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M3 20L9 9l3 5 3-7 6 13H3z" />
        <Circle cx={20} cy={4} r={3.5} fill="#D89A3A" stroke="none" />
      </Svg>
      {!rail && <Text style={[styles.logoText, { color: ink }]} maxFontSizeMultiplier={MAX_LOGO}>ParkQuest</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    borderRadius: RADIUS,
    boxShadow: '0 10px 30px rgba(0,0,0,0.12)',
  },
  edge: {
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  column: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: SIDEBAR_HEADER_TOP,
    paddingBottom: 12,
  },
  columnRail: {
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 6,
    marginBottom: 14,
    height: SIDEBAR_HEADER_H,
  },
  headerRail: {
    flexDirection: 'column',
    height: undefined,
    paddingLeft: 0,
    gap: 10,
  },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoText: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  bell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E5484D',
    borderWidth: 1.5,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingVertical: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchText: { fontSize: 16 },
  squareButton: {
    width: 44,
    height: 44,
    paddingHorizontal: 0,
    justifyContent: 'center',
    borderRadius: 14,
  },
  log: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46, paddingVertical: 6,
    borderRadius: 23,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 14px rgba(197,107,61,0.35)',
  },
  logText: { color: '#FFFBF1', fontSize: 16, fontWeight: '700' },
  draftDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#E5484D',
    borderWidth: 2,
  },
  // Takes the space down to your row at the bottom.
  places: { flex: 1, alignSelf: 'stretch', marginTop: 12 },
  placesRail: { alignItems: 'center' },
  tabs: { marginTop: 4, gap: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 40,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  rowBig: { minHeight: 46, borderRadius: 23 },
  rowRail: { width: 46, paddingHorizontal: 0, justifyContent: 'center' },
  rowIcon: { width: 22, alignItems: 'center' },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  rowLabelBig: { fontSize: 17 },
  rowLabelSelected: { fontWeight: '700' },
  count: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  railCount: {
    position: 'absolute',
    top: 3,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railCountText: { color: '#FFFBF1', fontSize: 10.5, fontWeight: '700' },
  groupLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 22,
    marginBottom: 6,
    paddingHorizontal: 12,
  },
  railRule: { width: 28, height: StyleSheet.hairlineWidth, marginVertical: 12 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
  },
  footerRail: { flexDirection: 'column-reverse', paddingLeft: 0, gap: 8 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meName: { fontSize: 15.5, fontWeight: '700' },
  meHandle: { fontSize: 13.5, marginTop: 1 },
  gear: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
