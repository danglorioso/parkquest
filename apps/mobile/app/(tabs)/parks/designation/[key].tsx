import { useLocalSearchParams } from 'expo-router';
import { ParksScreen } from '../index';

// Every park, opened from All parks on Explore: search, designation tabs,
// filters, and sorting. The key is the tab to open on, or "all".
export default function AllParksScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  return <ParksScreen listType={key} />;
}
