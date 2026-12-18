export interface NamedPerson {
  username: string | null;
  display_name: string | null;
}

// Words in display names that aren't names, such as "The Smith Family".
const NOT_NAMES = new Set([
  'the', 'and', 'for', 'from', 'with', 'family', 'adventures', 'travels', 'explorer', 'national', 'park', 'parks',
]);

const LINK = /(?:https?:\/\/|www\.)\S+/giu;
// The lookbehind and length limits keep this fast on very long text.
const EMAIL = /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/gu;
const HANDLE = /@[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The full name and username, plus each part of the name. Initials are skipped. */
function namesFor({ username, display_name }: NamedPerson): string[] {
  const fullName = display_name?.normalize('NFC').trim() ?? '';
  const parts = fullName
    .split(/\s+/)
    .map((part) => part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((part, i) => part.length >= (i === 0 ? 2 : 3));
  return [fullName, username?.normalize('NFC').trim() ?? '', ...parts];
}

/**
 * Replaces these people's names with "someone", along with any @handle or email.
 * Links become "a link". Words in `keep`, such as the park's name, stay. It can't
 * recognize the names of people who aren't listed.
 */
export function hideNames(text: string, people: NamedPerson[], keep = ''): string {
  const keepWords = new Set([...NOT_NAMES, ...wordsIn(keep)]);
  const names = [...new Set(people.flatMap(namesFor))]
    .filter((name) => name.length >= 2 && !keepWords.has(name.toLowerCase()))
    .sort((a, b) => b.length - a.length);

  let result = text
    .normalize('NFC')
    .replace(LINK, 'a link')
    .replace(EMAIL, 'someone')
    .replace(HANDLE, 'someone');

  if (names.length > 0) {
    const anyName = names.map((name) => escapeRegExp(name).replace(/\s+/g, '\\s+')).join('|');
    result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}_])(?:${anyName})(?![\\p{L}\\p{N}_])`, 'giu'), 'someone');
  }
  return result.replace(/\bsomeone(?:\s+someone\b)+/g, 'someone');
}
