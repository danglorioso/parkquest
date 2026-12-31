import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { badgeFamily, badgeLevel } from '@parkquest/types';
import { BadgeEditor, FAMILY_LABEL } from '@/components/admin/BadgeEditor';
import { Btn, BtnRow, isScheduled, outDay } from '@/components/admin/AdminForm';
import { BadgePatch } from '@/components/BadgePatch';
import { getAdminPage, useAdminRange, type AdminBadge } from '@/lib/adminPages';
import {
  AdminScreen, Chips, Comparison, GOOD, Meter, Panel, Pill, RangeHeader, Row, Tile, TileGrid,
  fmt, st, useAdminData, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';

// The app's admin badges (v2.1 redesign, item 58), on the web admin's data
// (/api/admin/pages/badges). Tap one to edit it (BadgeEditor).

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'never', label: 'Never earned' },
  { key: 'off', label: 'Off' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];

const MATCH: Record<Filter, (b: AdminBadge) => boolean> = {
  all: () => true,
  earned: b => b.earned > 0,
  never: b => b.earned === 0,
  off: b => !b.enabled,
};

export default function Badges() {
  const range = useAdminRange();
  const res = useAdminData(tok => getAdminPage(tok, 'badges', range), [range]);
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<AdminBadge | 'new' | null>(null);
  const d = res.data;
  const b = d?.bounds;
  const pct = (n: number) => (d?.members ? (n / d.members) * 100 : 0);
  const top = d?.badges[0];
  const list = d?.badges.filter(MATCH[filter]) ?? [];

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {d && b && (
        <>
          <TileGrid>
            <Tile label="Earned" value={fmt(d.earned.cur)} compare={<Comparison {...d.earned} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
            <Tile label="With a badge" value={`${Math.round(pct(d.membersWithBadge))}%`}
              compare={<Text style={st.compareMute}>{fmt(d.membersWithBadge)} members</Text>} />
            <Tile label="Most earned" value={<Text style={{ fontSize: 19 }}>{top?.name ?? '—'}</Text>}
              compare={top ? <Text style={st.compareMute}>{fmt(top.earned)} · {Math.round(pct(top.earned))}% of members</Text> : undefined} />
            <Tile label="Never earned" value={fmt(d.badges.filter(MATCH.never).length)} onPress={() => setFilter('never')}
              compare={<Text style={st.compareMute}>Nobody has these yet</Text>} />
            <Tile label="Badges" value={fmt(d.badges.length)}
              compare={<Text style={st.compareMute}>{d.badges.filter(MATCH.off).length ? `${d.badges.filter(MATCH.off).length} off` : 'All on'}</Text>} />
          </TileGrid>

          <BtnRow><Btn tone="primary" icon="add" label="New badge" onPress={() => setEditing('new')} /></BtnRow>
          <Chips items={FILTERS.map(f => ({ key: f.key, label: f.label, count: d.badges.filter(MATCH[f.key]).length }))} value={filter} onChange={setFilter} />

          <Panel sub={`Percentages are of all ${fmt(d.members)} members. Tap a badge to edit it.`}>
            {list.length === 0 && <Text style={st.empty}>No badges here.</Text>}
            {list.map((x, i) => {
              const share = pct(x.earned);
              return (
                <Row key={x.id} first={i === 0} onPress={() => setEditing(x)} style={[{ alignItems: 'flex-start', paddingVertical: 12 }, !x.enabled && { opacity: 0.6 }]}>
                  <BadgePatch emoji={x.emoji} tier={x.tier} design={x} earned size={64} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <Text style={[st.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>{x.name}</Text>
                      {!x.enabled ? <Pill tone="plain">Off</Pill> : isScheduled(x) && <Pill tone="info">Out {outDay(x.release_at!)}</Pill>}
                    </View>
                    <Text style={[st.rowMeta, { marginTop: 1 }]}>
                      Level {badgeLevel(x.tier, x)} · {FAMILY_LABEL[badgeFamily(x)]}{!x.icon ? ' · no icon yet' : ''}
                    </Text>
                    {x.description ? <Text style={[st.rowText, { fontSize: 13.5, marginTop: 4 }]}>{x.description}</Text> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 8 }}>
                      <Meter value={share / 100} width={110} />
                      <Text style={{ fontSize: 12.5, color: st.rowText.color }}>
                        <Text style={st.person}>{fmt(x.earned)}</Text> · {share >= 10 || share === 0 ? Math.round(share) : share.toFixed(1)}%
                      </Text>
                    </View>
                    {x.earned_in_range > 0 && b.range !== 'all' && (
                      <Text style={{ fontSize: 12, color: GOOD, marginTop: 3 }}>+{x.earned_in_range} {rangeDuring(b)}</Text>
                    )}
                  </View>
                </Row>
              );
            })}
          </Panel>
          {editing && (
            <BadgeEditor badge={editing === 'new' ? null : editing} choices={d} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); res.reload(); }} />
          )}
        </>
      )}
    </AdminScreen>
  );
}
