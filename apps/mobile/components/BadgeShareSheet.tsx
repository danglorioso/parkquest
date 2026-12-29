import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { BlurView } from 'expo-blur';
import { GlassButton } from '@/components/GlassButton';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { showToast } from '@/lib/toast';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C, useColors } from '@/lib/palette';
import type { BadgeDesign } from '@parkquest/types';
import { BadgePatch, badgeColor, type BadgeColorPair } from '@/components/BadgePatch';

// Share-to-feed popup for an earned badge, in the badge popup's style (v2.1
// redesign; no separate design): blurred backdrop, the patch glowing in its
// color, who can see it as the app's segmented control, a note and one
// Share to feed button. Shared by every place that shares a badge.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const AUDIENCE_OPTS = [
  { value: 'friends', label: 'Friends' },
  { value: 'public',  label: 'Public' },
  { value: 'private', label: 'Only me' },
] as const;
type Audience = typeof AUDIENCE_OPTS[number]['value'];

export interface ShareableBadge extends BadgeDesign {
  id: string;
  name: string;
  description?: string | null;
  emoji: string;
  tier: string;
  colors?: BadgeColorPair | null;
}

export function BadgeShareSheet({ badge, onClose }: { badge: ShareableBadge; onClose: () => void }) {
  const { getToken, userId } = useAuth();
  const T = useColors();
  const isDark = useColorScheme() === 'dark';
  const [caption, setCaption]             = useState('');
  const [audience, setAudience]           = useState<Audience>('friends');
  const [submitting, setSubmitting]       = useState(false);
  const [alreadyShared, setAlreadyShared] = useState(false);
  // The existing post, when this badge was shared already: it can be edited
  // (caption and who sees it) instead of shared again (Dan, Dec 5).
  const [existingId, setExistingId] = useState<number | null>(null);
  const color = badgeColor(badge);

  // One-time share: check if this badge was already posted
  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const tok = await getToken();
        if (!tok) return;
        const res = await fetch(
          `${BASE}/api/posts?userId=${userId}&badgeId=${encodeURIComponent(badge.id)}&limit=1`,
          { headers: { Authorization: `Bearer ${tok}` } }
        );
        if (res.ok) {
          const rows = await res.json() as Array<{ id: number; caption: string | null; visibility: string | null }>;
          if (Array.isArray(rows) && rows.length > 0) {
            setAlreadyShared(true);
            setExistingId(rows[0].id);
            setCaption(rows[0].caption ?? '');
            if (rows[0].visibility === 'public' || rows[0].visibility === 'friends' || rows[0].visibility === 'private') {
              setAudience(rows[0].visibility);
            }
          }
        }
      } catch {}
    })();
    // getToken intentionally omitted — unstable identity re-runs this every render
  }, [userId, badge.id]);

  const handleSave = async () => {
    if (existingId == null) return;
    setSubmitting(true);
    try {
      const tok = await getToken();
      if (!tok) return;
      const res = await fetch(`${BASE}/api/posts/${existingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ caption: caption.trim() || null, visibility: audience }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onClose();
      showToast('Post updated');
    } catch {
      Alert.alert('Something went wrong', 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    setSubmitting(true);
    try {
      const tok = await getToken();
      if (!tok) return;
      const res = await fetch(`${BASE}/api/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          badge_id: badge.id,
          caption: caption.trim() || null,
          visibility: audience,
          photos: [],
        }),
      });
      if (res.status === 409) { setAlreadyShared(true); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onClose();
      Alert.alert(`${badge.emoji} Badge shared to feed`);
    } catch {
      Alert.alert('Something went wrong', 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal keepOpen visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
        collapsable={false}
        onAccessibilityEscape={onClose}
      >
        {/* The badge popup's backdrop: blurred and dimmed. */}
        <BlurView intensity={30} tint={isDark ? 'dark' : 'default'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,6,5,0.5)' }]} />
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} accessible={false} />

        {/* Capped to the room on screen (above the keyboard): the badge and
            its words scroll; who sees it, the caption, and the button stay
            in view (a small iPhone or a landscape iPad with the keyboard up
            had pushed the button off). */}
        <View style={[styles.card, { maxHeight: '100%' }]}>
          <GlassButton style={styles.close} onPress={onClose} accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={C.ink} />
          </GlassButton>

          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} bounces={false} keyboardShouldPersistTaps="handled">

          {/* The patch with a soft glow in its own color, as in the badge popup. */}
          <View style={styles.patchWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.glow, { backgroundColor: color, shadowColor: color }]} />
            <BadgePatch emoji={badge.emoji} tier={badge.tier} design={badge} size={112} earned />
          </View>
          <Text style={styles.kicker}>{alreadyShared ? 'Your post' : 'Share to your feed'}</Text>
          <Text style={styles.name} accessibilityRole="header">{badge.name}</Text>
          {badge.description ? (
            <Text style={styles.desc} numberOfLines={3}>{badge.description}</Text>
          ) : null}
          </ScrollView>

          <Text style={styles.label}>Who can see it</Text>
          <GlassScrubTabs
            size="small"
            segments={AUDIENCE_OPTS.map(o => ({ key: o.value, label: o.label }))}
            active={audience}
            onChange={setAudience}
          />

          <TextInput
            value={caption}
            onChangeText={txt => setCaption(txt.slice(0, 500))}
            placeholder="Say something about it (optional)"
            placeholderTextColor={C.inkMute}
            multiline
            style={styles.caption}
          />
          {caption.length > 400 && <Text style={styles.count}>{caption.length} / 500</Text>}

          {/* Shared once only; after that, this edits the post instead. */}
          <TouchableOpacity accessibilityRole="button"
            onPress={alreadyShared ? handleSave : handleShare}
            disabled={submitting || (alreadyShared && existingId == null)}
            activeOpacity={0.85}
            style={[styles.shareBtn, { backgroundColor: T.primary }, submitting && { opacity: 0.6 }]}
          >
            {submitting ? (
              <ActivityIndicator color={C.onPrimary} />
            ) : (
              <Text style={styles.shareBtnText}>{alreadyShared ? 'Save changes' : 'Share to feed'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  // The badge popup's card (v2.1 redesign; Dan, Dec 5: share badge to match).
  card: {
    width: '100%', maxWidth: 420,
    backgroundColor: C.surface, borderRadius: 24,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 20, paddingTop: 28, paddingBottom: 20,
    alignItems: 'stretch',
  },
  close: {
    position: 'absolute', top: 12, right: 12, zIndex: 2,
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
  },
  patchWrap: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  glow: {
    position: 'absolute', width: 90, height: 90, borderRadius: 45, opacity: 0.35,
    shadowOpacity: 1, shadowRadius: 30, shadowOffset: { width: 0, height: 0 },
  },
  kicker: { textAlign: 'center', fontSize: 13, fontWeight: '700', color: C.inkMute },
  name: { textAlign: 'center', fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: C.ink, marginTop: 2 },
  desc: { textAlign: 'center', fontSize: 14, lineHeight: 19, color: C.inkSoft, marginTop: 4 },
  label: { fontSize: 13, fontWeight: '700', color: C.inkMute, marginTop: 20, marginBottom: 8 },
  caption: {
    marginTop: 12,
    minHeight: 76, maxHeight: 150,
    backgroundColor: C.surfaceAlt, borderRadius: 14,
    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12,
    fontSize: 15, color: C.ink, lineHeight: 20,
    textAlignVertical: 'top',
  },
  count: { fontSize: 12, color: C.inkMute, textAlign: 'right', marginTop: 4 },
  shareBtn: {
    marginTop: 16, minHeight: 52, paddingVertical: 6, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center',
  },
  shareBtnText: { fontSize: 16, fontWeight: '800', color: C.onPrimary },
});
