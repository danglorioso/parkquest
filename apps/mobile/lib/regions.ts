// The regions Explore's All parks and the You page's journal filter by.
export const REGIONS: Array<{ label: string; states: string[] }> = [
  { label: 'Northeast',     states: ['CT','ME','MA','NH','NJ','NY','PA','RI','VT'] },
  { label: 'Mid-Atlantic',  states: ['DC','DE','MD','NC','VA','WV'] },
  { label: 'Southeast',     states: ['AL','AR','FL','GA','KY','LA','MS','SC','TN'] },
  { label: 'Midwest',       states: ['IL','IN','IA','KS','MI','MN','MO','NE','ND','OH','SD','WI'] },
  { label: 'Southwest',     states: ['AZ','NM','OK','TX'] },
  { label: 'Mountain West', states: ['CO','ID','MT','NV','UT','WY'] },
  { label: 'Pacific Coast', states: ['CA','OR','WA'] },
  { label: 'Alaska',        states: ['AK'] },
  { label: 'Hawaii',        states: ['HI'] },
  { label: 'Territories',   states: ['AS','GU','MP','PR','VI'] },
];

/** The regions a park's states fall in ("CA,NV" → Pacific Coast, Mountain West). */
export function regionsOf(states: string | null | undefined): string[] {
  const list = (states ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return REGIONS.filter(r => list.some(s => r.states.includes(s))).map(r => r.label);
}
