import { useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/clerk-expo';
import { Tabs, useNavigationContainerRef, useRouter } from 'expo-router';
import { Badge, Icon, Label, NativeTabs } from 'expo-router/unstable-native-tabs';
import { usePendingRequestCount } from '../../lib/friendRequests';
import { EXPAND_TAB_BAR } from '../../lib/tabBar';
import { useNewFriendPosts } from '../../lib/feedSeen';
import { useUnreadCount, useUnreadFriendRequestCount } from '../../components/NotificationCenter';
import { Animated, DeviceEventEmitter, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { STATIC, usePalette } from '../../lib/palette';
import { theme } from '../../lib/theme';
import {
  BAR_EDGE, LOG_BUTTON_RIGHT, LOG_BUTTON_SIZE, PARK_SHEET_EVENT, SEARCH_CIRCLE, useLogButtonBottom, useSearchCircleBottom,
} from '../../lib/tabBar';
import { SearchOverlay } from '../../components/SearchOverlay';
import { LineIcon } from '../../components/LineIcon';
import { hasDrafts, onDraftsChanged } from '../../lib/drafts';
import { PadSidebar } from '../../components/PadSidebar';

// Apple's own tab bar (UITabBarController), so the selection lens, its
// magnification and the morphing are the real iOS 26 Liquid Glass. Search
// uses the system search role, which iOS draws as a separate circle, but it
// opens an overlay on the current page rather than a page (SearchButton).
// Re-tapping a tab returns to its first screen and scrolls to the top. Explore,
// Feed, Map and You handle that second tap themselves (useTabTaps).

// Log a visit floats just above the Search circle (see lib/tabBar.ts): the
// system bar can't hold a custom orange button.
const FAB = LOG_BUTTON_SIZE;
const IS_PAD = Platform.OS === 'ios' && Platform.isPad;

function LogVisitButton() {
  const router = useRouter();
  const bottom = useLogButtonBottom();
  const [hasDraft, setHasDraft] = useState(false);
  // Hidden while the map's park sheet is open on iPhone: its own Log a visit
  // bar sits right where this floats (Dan, Dec 4). The map says when.
  const [hidden, setHidden] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    hasDrafts().then(setHasDraft);
    return onDraftsChanged(() => { hasDrafts().then(setHasDraft); });
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PARK_SHEET_EVENT, (open: boolean) => setHidden(open));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    Animated.timing(fade, { toValue: hidden ? 0 : 1, duration: 180, useNativeDriver: true }).start();
  }, [hidden, fade]);

  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[styles.fabWrap, { bottom, opacity: fade }]}>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push('/(modals)/log-visit');
        }}
        accessibilityLabel={hasDraft ? 'Log a park visit — draft saved' : 'Log a park visit'}
        accessibilityRole="button"
      >
        {({ pressed }) => (
          <>
            <LinearGradient colors={['#D97A47', '#C2602F']} style={[styles.fab, pressed && styles.fabPressed]}>
              <LineIcon name="plus" size={26} strokeWidth={2.4} color="#FFFBF1" />
            </LinearGradient>
            {hasDraft && <View style={styles.draftDot} />}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

// The page behind the search overlay is about to show again, or the overlay
// has closed (useTabTaps leaves the Search tab then, if it's still selected).
const SEARCH_REVEALED = 'pq-search-revealed';
// Whether the overlay covers the screen, and when it was last asked to open.
const searchOverlay = { shown: false, askedAt: 0 };

// Search is a tab only so iOS draws its circle. A transparent button sits on
// top of the circle and opens the search overlay over whatever page is
// showing, so the tab is never selected by a tap. On iPad the sidebar's
// Search field opens the same overlay (the 'openSearch' event).
function SearchButton() {
  const bottom = useSearchCircleBottom();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('openSearch', () => {
      searchOverlay.askedAt = Date.now();
      setOpen(true);
    });
    return () => sub.remove();
  }, []);

  const onReveal = () => {
    searchOverlay.shown = false;
    searchOverlay.askedAt = 0;
    DeviceEventEmitter.emit(SEARCH_REVEALED);
  };
  const onClose = () => {
    setOpen(false);
    onReveal();
  };

  return (
    <>
      {!IS_PAD && (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            searchOverlay.askedAt = Date.now();
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Search"
          style={({ pressed }) => [styles.searchHit, { bottom }, pressed && styles.searchHitPressed]}
        />
      )}
      <SearchOverlay visible={open} onClose={onClose} onShown={() => { searchOverlay.shown = true; }} onReveal={onReveal} />
    </>
  );
}

// Tab taps that reach JavaScript as jumps between tabs. The action event fires
// before the state changes, so the selected tab read here is the one the tap
// started from.
// - A second tap on the selected tab that iOS doesn't handle itself (popping a
//   pushed screen or scrolling to the top): Explore and You scroll to the top,
//   Feed scrolls to the top and refreshes, and Map goes back to its home view.
//   iOS's own scroll to top only finds a scroll view along each screen's first
//   children, and You's sits behind its passport backdrop, so it never fired.
// - Selecting the Search tab itself (a tap at the circle's edge that misses
//   the button over it, or VoiceOver): open the overlay, then go back to the
//   tab that was showing as the overlay closes, and check that iOS really
//   left the Search page (see leaveSearch). Not sooner: switching tabs puts
//   the keyboard away, even under the overlay, so it came up, vanished, and
//   took search with it or came up again (Dan, Dec 26).
//
// Why check: expo-router hands the native bar a deferred copy of the selected
// tab (useDeferredValue in NativeTabsView). When iOS selects Search itself
// and navigation goes straight back, React can skip the render where that
// copy showed Search, so the bar is never told to leave it. Navigation is
// back on the old tab while iOS still shows the Search tab's blank page with
// its circle lit (Dan, Dec 20). The Search page's own appear and disappear
// events (searchPage) say what iOS shows.
const SEARCH_RETURN_DELAY = 300;
const SEARCH_RETURN_CHECKS = 8;
// How long the overlay gets to appear. If it can't (another modal is up), the
// Search tab is left anyway rather than stranding you on its blank page.
const SEARCH_SHOW_WAIT = 1500;

// Whether iOS is showing the Search tab's blank page, from the page's native
// appear and disappear events, which expo-router passes through from the
// trigger's options (they aren't in its types).
const SEARCH_PAGE_SHOWN = 'pq-search-page-shown';
const searchPage = { shown: false };
const searchPageEvents = {
  onWillAppear: () => {
    searchPage.shown = true;
    DeviceEventEmitter.emit(SEARCH_PAGE_SHOWN);
  },
  onWillDisappear: () => { searchPage.shown = false; },
};

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };

// Expo Router nests the app under a root route, so look for the tabs at any depth.
function findTabs(state: NavState | undefined): NavState | undefined {
  for (const route of state?.routes ?? []) {
    if (route.name === '(tabs)') return route.state;
    const nested = findTabs(route.state);
    if (nested) return nested;
  }
  return undefined;
}

/** Whether the tabs are what's showing, rather than a sheet or page over them. */
function tabsOnTop(state: NavState | undefined): boolean {
  const route = state?.routes[state.index ?? 0];
  return !!route && (route.name === '(tabs)' || tabsOnTop(route.state));
}

// Two quick taps on You, from any tab, open the admin dashboard for admins
// (Dan, Dec 29). iPad has Admin in its sidebar instead.
const DOUBLE_TAP = 500;

function useTabTaps() {
  const navigation = useNavigationContainerRef();
  const router = useRouter();
  const { user } = useUser();
  const isAdmin = useRef(false);
  isAdmin.current = user?.publicMetadata?.role === 'admin';
  useEffect(() => {
    let youTappedAt = 0;
    // The tab to go back to after Search was selected, and checks left.
    let returnTo: string | null = null;
    let checksLeft = 0;
    // Checks in a row that found the bar on Search after navigation left it.
    let barBehind = 0;
    // A sheet or page is over the tabs, so leaving Search waits for it.
    let covered = false;
    // Set while navigation is moved to Search to match the bar, so the
    // listener below doesn't take it for a tap (it runs inside dispatch).
    let matchingBar = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const currentTab = () => {
      const tabs = findTabs(navigation.getRootState() as NavState | undefined);
      return tabs?.routes[tabs.index ?? 0]?.name;
    };
    const jumpTo = (name: string) => navigation.dispatch({ type: 'JUMP_TO', payload: { name } });

    // Leave the Search tab, then check again until iOS has left it too.
    const leaveSearch = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (!returnTo) return;
      // Search is open: SEARCH_REVEALED starts this again as it closes.
      if (searchOverlay.shown) return;
      if (Date.now() - searchOverlay.askedAt < SEARCH_SHOW_WAIT) {
        timer = setTimeout(leaveSearch, SEARCH_RETURN_DELAY);
        return;
      }
      // Navigation refuses a tab change under a sheet or page. What's New over
      // Search used up every check that way and left the blank page behind it
      // (Dan, Dec 29). The state listener below starts this again.
      if (!tabsOnTop(navigation.getRootState() as NavState | undefined)) { covered = true; return; }
      covered = false;
      if (currentTab() === 'search') {
        barBehind = 0;
        jumpTo(returnTo);
      } else if (searchPage.shown) {
        // Navigation left Search but the bar didn't. It can just be late
        // (it caught up by itself in the simulator), so wait one check.
        // Still there: it was never told, so go back to Search to make the
        // two agree, then leave again on the next check.
        barBehind += 1;
        if (barBehind >= 2) {
          barBehind = 0;
          matchingBar = true;
          jumpTo('search');
          matchingBar = false;
        }
      } else {
        barBehind = 0;
        returnTo = null;
        return;
      }
      checksLeft -= 1;
      if (checksLeft > 0) timer = setTimeout(leaveSearch, SEARCH_RETURN_DELAY);
    };
    const startLeaving = (from: string) => {
      returnTo = from;
      checksLeft = SEARCH_RETURN_CHECKS;
      barBehind = 0;
      if (timer) clearTimeout(timer);
      timer = setTimeout(leaveSearch, SEARCH_RETURN_DELAY);
    };

    const revealed = DeviceEventEmitter.addListener(SEARCH_REVEALED, () => {
      if (!returnTo) return;
      checksLeft = SEARCH_RETURN_CHECKS;
      leaveSearch();
    });
    // Back on the tabs, with Search still to leave.
    const uncovered = navigation.addListener('state', () => {
      if (!covered || !tabsOnTop(navigation.getRootState() as NavState | undefined)) return;
      covered = false;
      checksLeft = SEARCH_RETURN_CHECKS;
      if (timer) clearTimeout(timer);
      timer = setTimeout(leaveSearch, SEARCH_RETURN_DELAY);
    });
    // iOS showed the Search page without the tap reaching navigation first.
    const shown = DeviceEventEmitter.addListener(SEARCH_PAGE_SHOWN, () => {
      if (returnTo) return;
      const now = currentTab();
      if (now && now !== 'search') startLeaving(now);
    });
    const unsubscribe = navigation.addListener('__unsafe_action__', ({ data }) => {
      if (data.action.type !== 'JUMP_TO') return;
      const name = (data.action.payload as { name?: string } | undefined)?.name;
      const selected = currentTab();
      if (name === 'search' && selected && selected !== 'search') {
        if (matchingBar) return;
        startLeaving(selected);
        DeviceEventEmitter.emit('openSearch');
        return;
      }
      if (name === 'profile' && isAdmin.current) {
        const now = Date.now();
        if (now - youTappedAt < DOUBLE_TAP) {
          youTappedAt = 0;
          // After this tap's own jump, which is still being handled here.
          setTimeout(() => router.push('/admin' as never), 0);
          return;
        }
        youTappedAt = now;
      } else {
        youTappedAt = 0;
      }
      if (!name || name !== selected) return;
      if (name === 'parks') DeviceEventEmitter.emit('parksTabPress');
      if (name === 'feed') DeviceEventEmitter.emit('feedTabPress');
      if (name === 'map') DeviceEventEmitter.emit('mapTabPress');
      if (name === 'profile') DeviceEventEmitter.emit('profileTabPress');
    });
    return () => {
      unsubscribe();
      uncovered();
      revealed.remove();
      shown.remove();
      if (timer) clearTimeout(timer);
    };
  }, [navigation, router]);
}

// How many things want you on the feed (Dan, Dec 4–5): unread
// notifications, waiting friend requests and new friends' posts. A request
// whose notification is still unread counts once.
function useFeedCount() {
  const pendingRequests = usePendingRequestCount();
  const unreadNotifications = useUnreadCount();
  const unreadRequestNotes = useUnreadFriendRequestCount();
  const newFriendPosts = useNewFriendPosts();
  return unreadNotifications + pendingRequests - Math.min(unreadRequestNotes, pendingRequests) + newFriendPosts;
}

// iPad (v2.1 redesign; Dan, Dec 11): the design's sidebar (components/PadSidebar.tsx)
// in place of a tab bar. Apple's sidebar can't hold Search, Log a visit, Your
// passport or you, and NativeTabs can't hide its bar, so iPad uses the
// JavaScript tab navigator with the sidebar as its tab bar. The pages make
// room for it with components/TabInsets.tsx.
function PadTabs() {
  const feedCount = useFeedCount();
  return (
    <>
      <Tabs
        tabBar={props => <PadSidebar {...props} feedCount={feedCount} />}
        screenOptions={{ headerShown: false, animation: 'none' }}
      >
        <Tabs.Screen name="parks" />
        <Tabs.Screen name="map" />
        <Tabs.Screen name="feed" />
        <Tabs.Screen name="profile" />
        {/* iPhone's Search circle; on iPad the sidebar's field opens the overlay. */}
        <Tabs.Screen name="search" options={{ href: null }} />
      </Tabs>
      <SearchButton />
    </>
  );
}

export default function TabsLayout() {
  return IS_PAD ? <PadTabs /> : <PhoneTabs />;
}

function PhoneTabs() {
  const { paletteId } = usePalette();
  // iOS keeps the tab bar shrunk when you go back within a tab (Dan, Dec 5:
  // back from Your stats, it stayed small). There's no call to expand it,
  // but switching shrinking off for a moment brings it back full size.
  const [minimize, setMinimize] = useState<'onScrollDown' | 'never'>('onScrollDown');
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const sub = DeviceEventEmitter.addListener(EXPAND_TAB_BAR, () => {
      setMinimize('never');
      if (t) clearTimeout(t);
      t = setTimeout(() => setMinimize('onScrollDown'), 400);
    });
    return () => { sub.remove(); if (t) clearTimeout(t); };
  }, []);
  const feedCount = useFeedCount();
  useTabTaps();

  return (
    <>
      {/* Selected tab in the theme's text color: green with the default
          Forest theme, in light and dark mode. */}
      <NativeTabs minimizeBehavior={minimize} tintColor={theme.primaryText[paletteId]}>
        {/* Explore is the Parks list until the v2.1 Explore screen is built. */}
        {/* iOS's own scroll-to-top is off here: on iPad it also fired when
            Explore came back from a collection, landing it at the top (Dan,
            Dec 5). A real second tap scrolls up via useTabTaps instead. */}
        <NativeTabs.Trigger name="parks" disableScrollToTop>
          <Label>Explore</Label>
          <Icon sf={{ default: 'safari', selected: 'safari.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="map" disableScrollToTop>
          <Label>Map</Label>
          <Icon sf={{ default: 'map', selected: 'map.fill' }} />
        </NativeTabs.Trigger>
        {/* iOS still pops a pushed post on a second tap; at the top of the
            stack, the tap reaches useTabTaps instead of scrolling. */}
        <NativeTabs.Trigger name="feed" disableScrollToTop>
          <Label>Feed</Label>
          <Icon sf={{ default: 'newspaper', selected: 'newspaper.fill' }} />
          {/* How many things want you on the feed (Dan, Dec 4–5): unread
              notifications, waiting friend requests and new friends' posts.
              The first two also have their own badges there: the count on
              the bell, and on People. */}
          {/* No text when there's nothing new: expo-router shows any text,
              hidden or not (a "0" showed; Dan, Dec 5). */}
          <Badge hidden={feedCount <= 0}>{feedCount > 0 ? (feedCount > 99 ? '99+' : String(feedCount)) : undefined}</Badge>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile" disableScrollToTop>
          <Label>You</Label>
          {/* No unread dot here (Dan, Dec 4): the bells on Explore and Feed
              carry the count, and the You page has no bell to explain it. */}
          <Icon sf={{ default: 'person', selected: 'person.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="search" role="search" options={searchPageEvents as never}>
          <Label>Search</Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      <LogVisitButton />
      <SearchButton />
    </>
  );
}

const styles = StyleSheet.create({
  searchHit: {
    position: 'absolute',
    right: BAR_EDGE,
    width: SEARCH_CIRCLE,
    height: SEARCH_CIRCLE,
    borderRadius: SEARCH_CIRCLE / 2,
  },
  // The taps don't reach the system circle, so show the press here.
  searchHitPressed: {
    backgroundColor: 'rgba(127,127,127,0.18)',
  },
  fabWrap: {
    position: 'absolute',
    right: LOG_BUTTON_RIGHT,
  },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 6px 14px rgba(197,107,61,0.45)',
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
  },
  // A draft is waiting: a 10pt dot with a 2pt ring that matches the page,
  // so it reads as cut out of the button.
  draftDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E5484D',
    borderWidth: 2,
    borderColor: STATIC.bg,
  },
});
