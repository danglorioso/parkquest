import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, TouchableOpacity, View,
  useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { useNavigation, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { sanitizeUsername } from '@parkquest/types';
import { Avatar } from '@/components/Avatar';
import { UsernameMessage, UsernameTrailing, usernameTone, useUsernameCheck } from '@/components/AuthAtoms';
import { SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { showToast } from '@/lib/toast';

// Settings › Profile (v2.1 redesign): photo, name, username and bio, moved out of
// the old one-page Settings. Save appears in place of ✕ once something
// changes; leaving with changes asks first, and the sheet can't be swiped
// away until they're saved or dropped.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export default function ProfileSettings() {
  const router = useRouter();
  const navigation = useNavigation();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const { user } = useUser();
  const T = useColors();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<{ uri: string; base64: string | null | undefined; mimeType?: string } | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [viewing, setViewing] = useState(false);
  // The viewer's square fits the shorter side, so a landscape iPad doesn't crop its top and bottom.
  const win = useWindowDimensions();
  const viewerSide = Math.min(win.width, win.height) * 0.86;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const original = useRef({ firstName: '', lastName: '', username: '', bio: '' });
  const bioRef = useRef<TextInput>(null);
  // The live check (same as One last thing); your own username counts as available.
  const check = useUsernameCheck(username, {
    first: firstName, last: lastName, current: original.current.username,
    getToken: () => getTokenRef.current(),
  });
  const usernameChanged = username !== original.current.username;
  const tone = usernameChanged ? usernameTone(check.state) : undefined;

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName ?? '');
    setLastName(user.lastName ?? '');
    setUsername(user.username ?? '');
    setAvatarPreview(user.imageUrl ?? null);
    original.current = { firstName: user.firstName ?? '', lastName: user.lastName ?? '', username: user.username ?? '', bio: '' };
    getTokenRef.current().then(tok => {
      if (!tok) { setLoading(false); return; }
      fetch(`${BASE}/api/profile`, { headers: { Authorization: `Bearer ${tok}` } })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (!data) return;
          setBio(data.bio ?? '');
          original.current.bio = data.bio ?? '';
          // The profile table is the source of truth for the username.
          if (data.username) { setUsername(data.username); original.current.username = data.username; }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    });
  // Loads once: user updates after a save would reset what's being typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const hasChanges =
    firstName !== original.current.firstName || lastName !== original.current.lastName ||
    username !== original.current.username || bio !== original.current.bio ||
    avatarFile !== null || removeAvatar;

  // No swiping the sheet away with unsaved changes.
  useEffect(() => {
    navigation.getParent()?.setOptions({ gestureEnabled: !hasChanges });
    return () => navigation.getParent()?.setOptions({ gestureEnabled: true });
  }, [navigation, hasChanges]);

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photo access needed', 'Allow photo access to change your profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8, base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const a = result.assets[0];
      setAvatarPreview(a.uri);
      setAvatarFile({ uri: a.uri, base64: a.base64, mimeType: a.mimeType });
      setRemoveAvatar(false);
    }
  };

  const onAvatar = () => {
    const hasImage = avatarPreview !== null && !removeAvatar;
    const canRemove = (user?.hasImage || avatarFile !== null) && !removeAvatar;
    Alert.alert('Profile photo', undefined, [
      ...(hasImage ? [{ text: 'View photo', onPress: () => setViewing(true) }] : []),
      { text: hasImage ? 'Choose new photo' : 'Choose photo', onPress: pickAvatar },
      ...(canRemove ? [{
        text: 'Remove photo', style: 'destructive' as const,
        onPress: () => { setAvatarPreview(null); setAvatarFile(null); setRemoveAvatar(true); },
      }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const save = async (after?: () => void) => {
    if (!user) return;
    if (username.trim().length < 3) { setUsernameError('Usernames need at least 3 characters'); return; }
    // The field already says why.
    if (usernameChanged && (check.state === 'taken' || check.state === 'reserved')) return;
    setError('');
    setUsernameError('');
    setSaving(true);
    try {
      // Photo through Clerk; its URL goes to our profile row below.
      let avatarUrl: string | null | undefined;
      if (removeAvatar) {
        try { await user.setProfileImage({ file: null as unknown as File }); avatarUrl = null; } catch { /* non-fatal */ }
      } else if (avatarFile?.base64) {
        try {
          // A base64 data URI, as Clerk's Expo docs do: RN blobs are unreliable.
          const mime = avatarFile.mimeType ?? 'image/jpeg';
          const image = await user.setProfileImage({ file: `data:${mime};base64,${avatarFile.base64}` });
          avatarUrl = image.publicUrl ?? null;
        } catch (e) { console.error('Avatar upload failed:', e); }
      }
      try { await user.update({ firstName: firstName.trim(), lastName: lastName.trim() }); } catch { /* non-fatal */ }

      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Not signed in');
      const res = await fetch(`${BASE}/api/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          display_name: [firstName.trim(), lastName.trim()].filter(Boolean).join(' ') || null,
          bio: bio.trim() || null,
          ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
        }),
      });
      if (!res.ok) {
        const body: { error?: string; reason?: string; suggestions?: string[] } = await res.json().catch(() => ({}));
        // Someone took it since the check: Taken, with suggestions.
        if (body.reason === 'taken') { check.markTaken(body.suggestions ?? []); return; }
        if (body.reason === 'reserved') { check.retry(); return; }
        const msg = body.error ?? 'Could not save';
        if (msg.toLowerCase().includes('username')) setUsernameError(msg); else setError(msg);
        return;
      }
      original.current = { firstName: firstName.trim(), lastName: lastName.trim(), username: username.trim(), bio: bio.trim() };
      setFirstName(f => f.trim()); setLastName(l => l.trim()); setBio(b => b.trim());
      setAvatarFile(null);
      setRemoveAvatar(false);
      showToast('Profile saved');
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  // Back with unsaved changes: save, drop them, or stay.
  useEffect(() => navigation.addListener('beforeRemove', (e) => {
    if (!hasChanges) return;
    e.preventDefault();
    Alert.alert('Save your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      { text: 'Save', onPress: () => save(() => navigation.dispatch(e.data.action)) },
    ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [navigation, hasChanges, firstName, lastName, username, bio, avatarFile, removeAvatar]);

  const saveButton = hasChanges ? (
    <TouchableOpacity accessibilityRole="button"
      onPress={() => save()}
      disabled={saving}
      style={[styles.save, { backgroundColor: T.primary }]}
      activeOpacity={0.85}
    >
      {saving ? <ActivityIndicator color="#FFFBF1" size="small" /> : <Text style={styles.saveText}>Save</Text>}
    </TouchableOpacity>
  ) : undefined;

  const name = [firstName, lastName].filter(Boolean).join(' ') || user?.username || '?';

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        style={settingsStyles.screen}
        contentContainerStyle={settingsStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SettingsTop title="Profile" back="Settings" right={saveButton} onBack={() => router.back()} />
        {loading ? <ActivityIndicator color={C.inkMute} style={{ marginTop: 40 }} /> : (
          <View style={[settingsStyles.body, { gap: 18 }]}>
            <View style={styles.top}>
              <TouchableOpacity accessibilityRole="button" onPress={onAvatar} activeOpacity={0.8} style={{ alignItems: 'center', gap: 8 }} accessibilityLabel="Profile photo">
                <View>
                  <Avatar url={avatarPreview && !removeAvatar ? avatarPreview : null} name={name} size={88} />
                  <View style={[styles.camera, { backgroundColor: T.primary }]}>
                    <Ionicons name="camera" size={13} color="#FFFBF1" />
                  </View>
                </View>
                <Text style={[styles.editPhoto, { color: T.primary }]}>Edit photo</Text>
              </TouchableOpacity>
              <View style={{ flex: 1, gap: 12 }}>
                <Field label="First name">
                  <TextInput
                    style={styles.input} value={firstName} onChangeText={setFirstName} maxLength={50}
                    placeholder="First" placeholderTextColor={C.inkMute} autoCapitalize="words" textContentType="givenName"
                  />
                </Field>
                <Field label="Last name">
                  <TextInput
                    style={styles.input} value={lastName} onChangeText={setLastName} maxLength={50}
                    placeholder="Last" placeholderTextColor={C.inkMute} autoCapitalize="words" textContentType="familyName"
                  />
                </Field>
              </View>
            </View>

            <Field label="Username" error={usernameError}>
              <View style={[styles.usernameBox, tone && { borderWidth: 1, borderColor: tone === 'good' ? C.visited : '#C04040' }]}>
                <Text style={styles.at}>@</Text>
                <TextInput
                  style={styles.usernameInput}
                  value={username}
                  // A pasted "@Dan.Hikes" becomes "danhikes".
                  onChangeText={v => { setUsername(sanitizeUsername(v)); setUsernameError(''); }}
                  placeholder="username" placeholderTextColor={C.inkMute}
                  autoCapitalize="none" autoCorrect={false} textContentType="username"
                />
                {usernameChanged ? <View style={styles.usernameTrail}><UsernameTrailing state={check.state} /></View> : null}
              </View>
              {usernameChanged ? (
                <View style={{ paddingHorizontal: 4 }}>
                  <UsernameMessage check={check} onPick={v => { setUsername(v); setUsernameError(''); }} />
                </View>
              ) : null}
            </Field>

            <Field label="Bio">
              <TextInput
                ref={bioRef}
                style={[styles.input, styles.bio]}
                value={bio}
                onChangeText={v => {
                  // Return dismisses the keyboard instead of adding a line.
                  if (v.includes('\n')) { bioRef.current?.blur(); return; }
                  setBio(v);
                }}
                maxLength={200}
                placeholder="A line or two about you"
                placeholderTextColor={C.inkMute}
                multiline
                returnKeyType="done"
                blurOnSubmit
              />
              <Text style={styles.count}>{bio.length}/200</Text>
            </Field>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        )}
      </ScrollView>

      <Modal visible={viewing} transparent animationType="fade" onRequestClose={() => setViewing(false)}>
        <Pressable style={styles.viewer} onPress={() => setViewing(false)} accessibilityRole="imagebutton" accessibilityLabel="Profile photo" accessibilityHint="Closes it" onAccessibilityEscape={() => setViewing(false)}>
          {avatarPreview && (
            <Image source={{ uri: avatarPreview }} style={{ width: viewerSide, height: viewerSide, borderRadius: 16 }} resizeMode="cover" />
          )}
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  camera: {
    position: 'absolute', right: 0, bottom: 0, width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg,
  },
  editPhoto: { fontSize: 13, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: C.inkMute, paddingHorizontal: 4 },
  input: {
    backgroundColor: C.surface, borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink,
  },
  usernameBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 14,
    borderWidth: 0.5, borderColor: C.hairline, paddingLeft: 14,
  },
  at: { fontSize: 16, fontWeight: '600', color: C.inkMute },
  usernameInput: { flex: 1, paddingLeft: 2, paddingRight: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  usernameTrail: { paddingRight: 14 },
  bio: { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
  count: { alignSelf: 'flex-end', fontSize: 12, color: C.inkMute, paddingHorizontal: 4 },
  error: { fontSize: 13, color: '#E5484D', paddingHorizontal: 4 },
  save: { minHeight: 38, paddingVertical: 4, borderRadius: 19, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minWidth: 72 },
  saveText: { fontSize: 15, fontWeight: '800', color: '#FFFBF1' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
});
