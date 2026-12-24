// Someone's Stamps tab when you can't see any of their National Park stamps
// but they have some (Dan, Dec 19): "hasn't stamped any yet" would be wrong.
// /api/profile/[userId] counts the parks you can't see by what hides them:
// `friends` (visits set to Friends, and you aren't friends) and `private`
// (Only me, which nobody else sees).

export interface HiddenStamps {
  friends: number;
  private: number;
}

const parks = (n: number) => `${n} National ${n === 1 ? 'Park' : 'Parks'}`;

/** The empty Stamps tab's line, or null when they really have none. */
export function hiddenStampsLine(first: string, hidden: HiddenStamps | undefined, total: number): string | null {
  if (hidden && hidden.friends + hidden.private > 0) {
    const { friends, private: own } = hidden;
    if (own === 0) {
      return `${first}'s ${friends === 1 ? 'National Park stamp is' : `${friends} National Park stamps are`} for friends only.`;
    }
    if (friends === 0) return `${first} has stamped ${parks(own)}, ${own === 1 ? 'kept' : 'all kept'} private.`;
    return `${first} has stamped ${parks(friends + own)}: ${friends} for friends only, ${own} kept private.`;
  }
  // An API without the split: the total still says they aren't empty.
  if (total > 0) return `${first} has stamped ${parks(total)} but hasn't shared them with you.`;
  return null;
}

/**
 * Under a stamps grid that's missing some: "2 more are for friends only."
 * Null when nothing's hidden. `shown` and `total` are the fallback for an API
 * without the split.
 */
export function hiddenStampsMoreLine(hidden: HiddenStamps | undefined, shown: number, total: number): string | null {
  if (!hidden) {
    const n = total - shown;
    return n > 0 ? `${n} more ${n === 1 ? "isn't" : "aren't"} shared with you.` : null;
  }
  const { friends, private: own } = hidden;
  const n = friends + own;
  if (n === 0) return null;
  const are = n === 1 ? 'is' : 'are';
  if (own === 0) return `${n} more ${are} for friends only.`;
  if (friends === 0) return `${n} more ${are} kept private.`;
  return `${n} more aren't shared: ${friends} for friends only, ${own} kept private.`;
}
