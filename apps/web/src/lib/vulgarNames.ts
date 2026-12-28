import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

// Vulgar words and slurs aren't allowed in usernames. The word list comes from
// the obscenity package, which also sees through swaps like "sh1t" and repeated
// letters. It stays on the server: the username check (lib/usernameCheck.ts)
// covers sign-up and Settings on the web and in every version of the app.
// Usernames people already have aren't affected.

const english = englishDataset.build();
const matcher = new RegExpMatcher({
  ...english,
  ...englishRecommendedTransformers,
  // Ordinary words and names the list would otherwise catch.
  whitelistedTerms: [...(english.whitelistedTerms ?? []), 'analemma', 'assort', 'cockpit', 'cockatoo', 'cockatiel', 'dickson', 'dickinson', 'vandyke', 'shiitake', 'mishit', 'penistone'],
});

// Missing from the package's list. Milford and Ashkenazi are fine.
const ALSO = /hitler|(?<!ashke)nazi|kkk|phuck|dumbass|jizz|milf(?!ord)/;

/** "f_u_c_k" and "fu_ck" as one word: drops the underscores around single letters and between pairs. */
function joinShortPieces(name: string): string {
  return name.split('_').reduce((out, piece, i, all) =>
    i === 0 ? piece : out + (piece.length === 1 || all[i - 1].length === 1 || (piece.length <= 2 && all[i - 1].length <= 2) ? '' : '_') + piece, '');
}

export function isVulgarName(name: string): boolean {
  const lower = name.toLowerCase();
  return [lower, lower.replace(/_/g, ' '), joinShortPieces(lower)].some((n) => ALSO.test(n) || matcher.hasMatch(n));
}
