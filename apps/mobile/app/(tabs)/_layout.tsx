import { useEffect, useState } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { DeviceEventEmitter, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { STATIC } from '../../lib/palette';
import FloatingTabBar from '../../components/FloatingTabBar';
import { LineIcon, type LineIconName } from '../../components/LineIcon';
import { hasDrafts, onDraftsChanged } from '../../lib/drafts';
import { OnboardingWalkthrough } from '../../components/OnboardingWalkthrough';

// The tab bar passes the color (selected or muted); selected icons draw a
// heavier stroke, as in the design.
const tabIcon = (name: LineIconName) => ({ focused, color }: { focused: boolean; color: string }) => (
  <LineIcon name={name} size={21} strokeWidth={focused ? 2.1 : 1.7} color={color} />
);

// The + is the only colored control in the bar, and always this orange,
// whatever park theme is chosen.
function LogVisitButton() {
  const router = useRouter();
  const [hasDraft, setHasDraft] = useState(false);

  useEffect(() => {
    hasDrafts().then(setHasDraft);
    return onDraftsChanged(() => { hasDrafts().then(setHasDraft); });
  }, []);

  return (
    <Pressable
      onPress={() => router.push('/(modals)/log-visit')}
      accessibilityLabel={hasDraft ? 'Log a park visit — draft saved' : 'Log a park visit'}
      accessibilityRole="button"
      style={styles.fabSlot}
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
  );
}

export default function TabsLayout() {
  return (
    <>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        {/* Explore is the Parks list until the v3 Explore screen is built. */}
        <Tabs.Screen
          name="parks"
          options={{ title: 'Explore', tabBarIcon: tabIcon('compass') }}
        />
        <Tabs.Screen
          name="map"
          listeners={({ navigation }) => ({
            tabPress: () => {
              if (navigation.isFocused()) {
                DeviceEventEmitter.emit('mapTabPress');
              }
            },
          })}
          options={{ title: 'Map', tabBarIcon: tabIcon('map') }}
        />
        <Tabs.Screen
          name="log-visit-placeholder"
          options={{
            title: '',
            tabBarButton: () => <LogVisitButton />,
          }}
        />
        <Tabs.Screen
          name="feed"
          listeners={({ navigation }) => ({
            tabPress: () => {
              // Nested feed stack: only refresh when already sitting on the
              // feed list itself. If we're pushed into a park detail screen,
              // let the default tabPress action pop the stack back to the
              // list without also refetching/scroll-animating the feed.
              if (navigation.isFocused()) {
                const state = navigation.getState();
                const feedRoute = state.routes[state.index];
                const nestedIndex = (feedRoute as { state?: { index?: number } }).state?.index ?? 0;
                if (nestedIndex === 0) {
                  DeviceEventEmitter.emit('feedTabPress');
                }
              }
            },
          })}
          options={{ title: 'Feed', tabBarIcon: tabIcon('feed') }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: 'You', tabBarIcon: tabIcon('user') }}
        />
      </Tabs>
      <OnboardingWalkthrough />
    </>
  );
}

const styles = StyleSheet.create({
  fabSlot: {
    width: 56,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
    top: -2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E5484D',
    borderWidth: 2,
    borderColor: STATIC.bg,
  },
});
