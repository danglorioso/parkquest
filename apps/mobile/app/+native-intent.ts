import { openWhenReady, pageForLink } from '@/lib/incoming';

// Every link iOS hands the app comes through here before the router sees it.
// Shared links open on top of the app's own first screen, once it's ready, so
// there's always something to go back to. Anything else just opens the app.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  const page = pageForLink(path);
  if (page) openWhenReady(page);
  // While the app is running, an empty path leaves it where it is.
  return initial ? '/' : '';
}
