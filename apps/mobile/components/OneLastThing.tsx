import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AuthButton, AuthField, AuthHeader, ErrorBox, GlassBack, TermsCheckbox, UsernameField,
  type UsernameCheckState,
} from '@/components/AuthAtoms';
import { STATIC as C } from '@/lib/palette';

// "One last thing." (v2.1 redesign): the username step after Verify on Create
// account, and for a new Apple or Google account. First and last name are
// optional (filled in when Apple or Google share them); Enter ParkQuest stays
// off until the check says the username is available. `terms` adds the Terms
// checkbox for Apple and Google, who skip Create account where it's ticked.

export function OneLastThing({
  firstName, lastName, onFirstName, onLastName, username, onUsername, check,
  terms, error, busy, onSubmit, onBack,
}: {
  firstName: string; lastName: string;
  onFirstName: (v: string) => void; onLastName: (v: string) => void;
  username: string; onUsername: (v: string) => void; check: UsernameCheckState;
  terms?: { checked: boolean; onToggle: () => void };
  error: string; busy: boolean; onSubmit: () => void; onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const ready = check.state === 'available' && (!terms || terms.checked);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.screen}>
      <ScrollView
        contentContainerStyle={[st.form, { paddingTop: insets.top + (onBack ? 10 : 62), paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {onBack ? <GlassBack onPress={onBack} /> : null}
        <AuthHeader title="One last thing." sub="Choose a username for your explorer profile." />
        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <AuthField
              label="First name" value={firstName} onChange={onFirstName} placeholder="Optional"
              autoCapitalize="words" textContentType="givenName"
            />
          </View>
          <View style={{ flex: 1 }}>
            <AuthField
              label="Last name" value={lastName} onChange={onLastName} placeholder="Optional"
              autoCapitalize="words" textContentType="familyName"
            />
          </View>
        </View>
        <UsernameField
          value={username} onChange={onUsername} check={check} autoFocus
          onSubmit={ready ? onSubmit : undefined}
        />
        {terms ? <TermsCheckbox checked={terms.checked} onToggle={terms.onToggle} /> : null}
        {error ? <ErrorBox msg={error} /> : null}
        <AuthButton label="Enter ParkQuest →" onPress={onSubmit} loading={busy} disabled={!ready} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Someone who leaves One last thing keeps their sign-up (email verified, or
// Apple / Google linked) and comes back to the step at the next sign-in. Not
// straight away: Back from the step would otherwise bounce them right back.
let pendingDismissed = false;
export const dismissPendingSignUp = () => { pendingDismissed = true; };
export const pendingSignUpDismissed = () => pendingDismissed;

/** True when a Clerk error says the username is already in use. */
export function isUsernameTaken(e: unknown): boolean {
  const errs = (e as { errors?: { code?: string; meta?: { paramName?: string } }[] })?.errors ?? [];
  return errs.some(x => x.code === 'form_identifier_exists' && (!x.meta?.paramName || x.meta.paramName === 'username'));
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  form: { paddingHorizontal: 20, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 10 },
});
