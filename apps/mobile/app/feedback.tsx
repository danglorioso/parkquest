import { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import type { FeedbackCategory } from '@parkquest/types';
import { CloseButton, SettingsGroup, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { submitFeedback } from '@/lib/api';
import { STATIC as C, useColors } from '@/lib/palette';
import { showToast } from '@/lib/toast';

// Send feedback (v2.1 redesign): a system sheet like Settings and Interests,
// opened from the You page and Settings → Help. Replaces the old slide-up
// modal (Dan, Dec 5). The type is a segmented control like Appearance's, then
// the message, then optional contact details.

const TYPES: { key: FeedbackCategory; label: string }[] = [
  { key: 'bug', label: 'Bug' },
  { key: 'suggestion', label: 'Idea' },
  { key: 'question', label: 'Question' },
  { key: 'other', label: 'Other' },
];

const PLACEHOLDER: Record<FeedbackCategory, string> = {
  bug: 'What happened, and what did you expect instead?',
  suggestion: 'What would you like added or changed?',
  question: "What's your question?",
  other: 'Tell us anything.',
};

export default function FeedbackScreen() {
  const router = useRouter();
  const { primary } = useColors();
  // Clerk's getToken changes identity every render: a ref, never a dependency.
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [message, setMessage] = useState('');
  const [page, setPage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);

  const ready = !!category && !!message.trim();

  const send = async () => {
    if (!category || !message.trim() || sending) return;
    setSending(true);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error('Not signed in');
      await submitFeedback(token, {
        category,
        page: page.trim() || undefined,
        message: message.trim(),
        contactName: name.trim() || undefined,
        contactEmail: email.trim() || undefined,
      });
      showToast('Thanks for the feedback');
      router.back();
    } catch {
      setSending(false);
      showToast('Could not send your feedback', 'error');
    }
  };

  // The ScrollView is the sheet's root (see SHEET.large), and moves the
  // fields above the keyboard itself.
  return (
    <ScrollView
      onAccessibilityEscape={() => router.back()}
      style={settingsStyles.screen}
      contentContainerStyle={settingsStyles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      <SettingsTop title="Send feedback" right={<CloseButton onPress={() => router.back()} />} />
      <Text style={styles.intro}>Found a bug or have an idea? We read every message.</Text>

      <View style={settingsStyles.body}>
        <SettingsGroup title="What's it about?">
          <View style={styles.segPad}>
            <View style={styles.segTrack}>
              {TYPES.map(t => {
                const on = category === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setCategory(t.key)}
                    style={[styles.seg, on && styles.segOn]}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.segText, on && { color: C.ink }]}>{t.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </SettingsGroup>

        <SettingsGroup title="Message">
          <TextInput
            value={message}
            onChangeText={t => setMessage(t.slice(0, 4000))}
            placeholder={category ? PLACEHOLDER[category] : 'Your feedback'}
            placeholderTextColor={C.inkMute}
            style={[styles.input, styles.message]}
            multiline
          />
          <TextInput
            value={page}
            onChangeText={t => setPage(t.slice(0, 100))}
            placeholder="Where in the app? (optional)"
            placeholderTextColor={C.inkMute}
            style={styles.input}
            returnKeyType="done"
          />
        </SettingsGroup>

        <SettingsGroup
          title="Contact (optional)"
          note="Only the ParkQuest team sees your feedback. Your account ID is saved with it, even if you leave these blank, to help prevent abuse. If you delete your account, your ID, name and email are removed."
        >
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Name"
            placeholderTextColor={C.inkMute}
            style={styles.input}
            textContentType="name"
            autoComplete="name"
            returnKeyType="next"
          />
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor={C.inkMute}
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="done"
          />
        </SettingsGroup>

        <TouchableOpacity
          style={[styles.send, { backgroundColor: ready ? primary : C.surfaceAlt }]}
          onPress={send}
          disabled={!ready || sending}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          {sending
            ? <ActivityIndicator color="#FFFBF1" />
            : (
              <Text style={[styles.sendText, !ready && { color: C.inkMute }]}>
                {!category ? 'Pick a type' : !message.trim() ? 'Write a message' : 'Send'}
              </Text>
            )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  intro: { paddingTop: 6, paddingHorizontal: 18, fontSize: 14, lineHeight: 20, color: C.inkSoft },
  segPad: { padding: 12 },
  segTrack: { flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: C.surfaceAlt },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9 },
  segOn: { backgroundColor: C.surface, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' },
  segText: { fontSize: 13, fontWeight: '700', color: C.inkSoft },
  input: { paddingHorizontal: 14, paddingVertical: 14, fontSize: 15, color: C.ink },
  message: { minHeight: 140, paddingTop: 14, textAlignVertical: 'top' },
  send: { minHeight: 52, paddingVertical: 6, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
});
