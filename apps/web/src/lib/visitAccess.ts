/** Whether someone can see a visit. A visit with no setting counts as private. */
export function canSeeVisit(
  visibility: string | null,
  viewer: { isOwner: boolean; isFriend: boolean }
): boolean {
  if (viewer.isOwner || visibility === 'public') return true;
  return visibility === 'friends' && viewer.isFriend;
}
