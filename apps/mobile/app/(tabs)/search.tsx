import { SearchOverlay } from '@/components/SearchOverlay';

// The tab bar's Search circle. Shows the current search as a full screen
// until the Search screen is rebuilt (session 24).
export default function SearchTab() {
  return <SearchOverlay inline visible onClose={() => {}} />;
}
