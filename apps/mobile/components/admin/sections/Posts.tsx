import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C } from '@/lib/palette';
import { getAdminPage, POST_FILTERS, useAdminRange, type AdminPost, type PostFilter } from '@/lib/adminPages';
import {
  AdminScreen, BAD, Chips, Comparison, Panel, RangeHeader, ShowMore, Tile, TileGrid,
  dayLabel, etDay, fmt, st, useAdminPaged, useIsWide, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';
import { useAdminLink } from '@/components/admin/AdminNav';

// The app's admin posts (v2.1 redesign, item 58), on the web admin's data
// (/api/admin/pages/posts): everything shared in the range, newest first.

export default function Posts() {
  const router = useRouter();
  const link = useAdminLink();
  const range = useAdminRange();
  const [filter, setFilter] = useState<PostFilter>('all');
  const res = useAdminPaged(
    (tok, page) => getAdminPage(tok, 'posts', range, { filter, page }),
    r => r.posts,
    [range, filter],
  );
  const d = res.data;
  const b = d?.bounds;
  const since = b ? rangeSince(b) : undefined;
  const cols = useIsWide() ? 4 : 2;

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {d && b && (
        <>
          <TileGrid>
            <Tile label="Posts" value={fmt(d.tiles.posts.cur)} compare={<Comparison {...d.tiles.posts} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="People posting" value={fmt(d.tiles.posters.cur)} compare={<Comparison {...d.tiles.posters} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Likes" value={fmt(d.tiles.likes.cur)} compare={<Comparison {...d.tiles.likes} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Comments" value={fmt(d.tiles.comments.cur)} compare={<Comparison {...d.tiles.comments} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Reported, open" value={fmt(d.openReported)} onPress={d.openReported ? () => link('/admin/reports') : undefined}
              compare={<Text style={[st.compareMute, d.openReported > 0 && { color: BAD, fontWeight: '600' }]}>{d.openReported ? 'Waiting in Reports' : 'All clear'}</Text>} />
          </TileGrid>

          <Chips items={POST_FILTERS.map(f => ({ key: f.key, label: f.label, count: d.counts[f.key] }))} value={filter} onChange={setFilter} />

          <Panel>
            {res.all.length === 0 ? (
              <Text style={st.empty}>No posts here {rangeDuring(b)}.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 }}>
                {res.all.map(p => (
                  <View key={p.id} style={{ width: `${(100 - (cols - 1) * 4) / cols}%` }}>
                    <PostTile post={p} onPress={() => router.push(`/p/${p.id}` as never)} onPerson={u => router.push(`/u/${encodeURIComponent(u)}` as never)} />
                  </View>
                ))}
              </View>
            )}
            <View style={{ marginTop: res.hasMore ? 16 : 0 }}>
              <ShowMore hasMore={res.hasMore} loading={res.loadingMore} onPress={res.loadMore} />
            </View>
          </Panel>
        </>
      )}
    </AdminScreen>
  );
}

function PostTile({ post, onPress, onPerson }: { post: AdminPost; onPress: () => void; onPerson: (u: string) => void }) {
  return (
    <View>
      <Pressable accessibilityRole="button" onPress={onPress} style={{ aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: C.surfaceAlt }}>
        {post.photo ? (
          <Image source={{ uri: post.photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={String(post.id)} />
        ) : (
          <View style={{ padding: 12, flex: 1 }}>
            <Text style={{ fontSize: 14, lineHeight: 20, color: C.inkSoft }} numberOfLines={6}>
              {post.badge
                ? <>Shared the <Text style={{ fontWeight: '700', color: C.ink }}>{post.badge}</Text> badge</>
                : post.caption || <Text style={st.mute}>{post.park ? `Logged ${post.park}` : 'No photo or caption'}</Text>}
            </Text>
          </View>
        )}
        {post.photo_count > 1 && (
          <View style={{ position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: 'rgba(0,0,0,0.45)' }}>
            <Ionicons name="images" size={11} color="#fff" />
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#fff' }}>{post.photo_count}</Text>
          </View>
        )}
        {post.reports > 0 && (
          // Solid tag color goes on an inner plain View (dynamic colors).
          <View style={{ position: 'absolute', top: 8, left: 8, borderRadius: 99, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: post.open_reports ? BAD : 'rgba(0,0,0,0.45)' }}>
              <Ionicons name="flag" size={10} color="#fff" />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#fff' }}>{post.open_reports ? `${post.open_reports} open` : `${post.reports} resolved`}</Text>
            </View>
          </View>
        )}
      </Pressable>
      <Text style={{ marginTop: 7, fontSize: 13, color: C.inkSoft }} numberOfLines={1}>
        {post.username
          ? <Text style={st.person} onPress={() => onPerson(post.username!)}>@{post.username}</Text>
          : 'No profile'}
        {post.park ? <Text style={st.mute}> · {post.park}</Text> : null}
      </Text>
      <Text style={{ fontSize: 12.5, color: C.inkMute }} numberOfLines={1}>
        {dayLabel(etDay(post.created_at))} · {post.likes} {post.likes === 1 ? 'like' : 'likes'} · {post.comments} {post.comments === 1 ? 'comment' : 'comments'}
        {post.visibility && post.visibility !== 'public' ? ` · ${post.visibility === 'friends' ? 'Friends' : 'Private'}` : ''}
      </Text>
    </View>
  );
}
