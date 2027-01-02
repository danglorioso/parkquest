import type {
  AdminCollection, BadgeColorFamily, BadgeCondition, BadgeLevel, CollectionInput,
} from '@parkquest/types';
import { req } from '@/lib/api';
import type { ActivityEvent, AdminUser } from '@/lib/adminPages';

// What the app's admin can change, on the web admin's own endpoints. Types
// mirror apps/web/src/lib; keep them in step when those change.

const send = (method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown): RequestInit =>
  ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

// ── Usernames ────────────────────────────────────────────────────────────────

export interface ReservedUsername {
  username: string;
  note: string | null;
  created_at: string;
  reserved_by: string;
  /** Someone who already had the name, and keeps it. */
  held_by: { username: string; display_name: string | null } | null;
}
export const getReservedUsernames = (t: string) => req<{ reserved: ReservedUsername[] }>('/api/admin/pages/usernames', t);
export const reserveUsername = (t: string, username: string, note: string) =>
  req<{ reserved: string }>('/api/admin/usernames', t, send('POST', { username, note }));
export const freeUsername = (t: string, username: string) =>
  req<{ freed: string }>(`/api/admin/usernames?username=${encodeURIComponent(username)}`, t, send('DELETE'));

// ── Email ────────────────────────────────────────────────────────────────────

export interface EmailHealth {
  configured: boolean;
  checks: { id: string; tone: 'good' | 'warn' | 'bad'; label: string; detail?: string; at?: string }[];
  emails: { id: string; at: string; kind: string; to: string; subject: string; status: string }[];
  logError: string | null;
  counts: { total: number; delivered: number; bounced: number; complained: number; opened: number; failed: number; pending: number };
}
export const getEmailHealth = (t: string) => req<EmailHealth>('/api/admin/pages/email', t);

// ── Broadcast ────────────────────────────────────────────────────────────────

export interface Broadcast { message: string; title: string | null; audience_label: string | null; sent_at: string; recipient_count: number; read_count?: number }
export interface BroadcastPerson { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }
export interface BroadcastBody {
  title?: string; message?: string; audience: 'all' | 'segment' | 'users'; audience_label: string;
  filters?: ({ type: 'min_visits'; value: number } | { type: 'visited_park'; park_code: string })[];
  user_ids?: string[]; dry_run: boolean;
  /** The page it opens when tapped (packages/types/src/broadcastLinks.ts). */
  url?: string;
}
export const getBroadcasts = (t: string) => req<{ broadcasts: Broadcast[] }>('/api/admin/notifications', t);
/** With `dry_run`, only counts who would get it. */
export const sendBroadcast = (t: string, body: BroadcastBody) =>
  req<{ recipient_count: number; push_count?: number }>('/api/admin/notifications', t, send('POST', body));
export interface ScheduledBroadcast {
  id: number; title: string; message: string; audience: BroadcastBody['audience']; audience_label: string;
  filters: NonNullable<BroadcastBody['filters']>; people: BroadcastPerson[]; url?: string | null; send_at: string;
  /** late: its time passed, but it can still go out. missed: too late now. failed: it started, but didn't finish. */
  state: 'waiting' | 'late' | 'missed' | 'failed';
}
export const getScheduledBroadcasts = (t: string) => req<{ scheduled: ScheduledBroadcast[] }>('/api/admin/notifications/scheduled', t);
export const scheduleBroadcast = (t: string, body: Omit<BroadcastBody, 'dry_run'> & { send_at: string }) =>
  req<{ id: number; send_at: string }>('/api/admin/notifications/scheduled', t, send('POST', body));
export const cancelBroadcast = (t: string, id: number) =>
  req<{ canceled: number }>(`/api/admin/notifications/scheduled?id=${id}`, t, send('DELETE'));
export const findRecipients = (t: string, q: string) =>
  req<{ users: BroadcastPerson[] }>(`/api/admin/notifications/recipients?q=${encodeURIComponent(q)}`, t);

// ── Collections ──────────────────────────────────────────────────────────────

export interface ParkChoice { park_code: string; name: string; states?: string; designation?: string | null; is_national_park?: boolean; image_url?: string | null }
export type CollectionRow = AdminCollection & { started: number; finished: number };
export interface AdminCollections { collections: CollectionRow[]; parks: ParkChoice[]; members: number }
export const getAdminCollections = (t: string) => req<AdminCollections>('/api/admin/pages/collections', t);
export const saveCollection = (t: string, id: number | null, body: CollectionInput) =>
  req(id ? `/api/admin/collections/${id}` : '/api/admin/collections', t, send(id ? 'PATCH' : 'POST', body));
export const deleteCollection = (t: string, id: number) => req(`/api/admin/collections/${id}`, t, send('DELETE'));

// ── Badges ───────────────────────────────────────────────────────────────────

export interface BadgeBody {
  name: string; description: string; icon: string | null; level: BadgeLevel; color_family: BadgeColorFamily;
  conditions: BadgeCondition[]; enabled: boolean; release_at: string | null; tier: string; colors: unknown; emoji?: string;
}
export const saveBadge = (t: string, id: number | null, body: BadgeBody) =>
  req(id ? `/api/admin/custom-badges/${id}` : '/api/admin/custom-badges', t, send(id ? 'PATCH' : 'POST', body));
export const deleteBadge = (t: string, id: number) => req(`/api/admin/custom-badges/${id}`, t, send('DELETE'));

// ── Parks ────────────────────────────────────────────────────────────────────

export interface ParkForm {
  park_code: string; name: string; states: string; designation: string; is_national_park: boolean;
  latitude: string; longitude: string; description: string; image_url: string;
}
export type ParkField = Exclude<keyof ParkForm, 'park_code'>;
type ParkSnapshot = { [K in ParkField]: ParkForm[K] | null };
type NpsUnit = Omit<ParkForm, 'is_national_park'>;

export interface ParkGuards {
  /** Adding a park, or changing its designation: needs the park code typed. */
  structural: boolean;
  impact: {
    isNew: boolean;
    nationalParks: { before: number; after: number };
    typeChanges: { key: string; label: string; before: number; after: number }[];
    atRiskBadges: { badge_id: string; name: string; holders: { clerk_user_id: string; username: string | null }[] }[];
  };
  coordinateWarning: string | null;
}
export interface ParkAcks { confirm_code: string; acknowledge_badge_loss: boolean; acknowledge_far_coordinates: boolean }

/** NPS's spellings of "National Park". Any of them counts as one. */
export const NP_DESIGNATIONS = ['National Park', 'National Park & Preserve', 'National Parks', 'National and State Parks'];
export const isNationalPark = (d: string) => NP_DESIGNATIONS.includes(d) || /\bNational Parks?\b/.test(d);

const fromUnit = (u: NpsUnit): ParkForm => ({ ...u, is_national_park: isNationalPark(u.designation) });
const fromPark = (park_code: string, p: ParkSnapshot): ParkForm => ({
  park_code, name: p.name ?? '', states: p.states ?? '', designation: p.designation ?? '', is_national_park: !!p.is_national_park,
  latitude: p.latitude ?? '', longitude: p.longitude ?? '', description: p.description ?? '', image_url: p.image_url ?? '',
});

export const getParkForm = async (t: string, code: string) => {
  const { park } = await req<{ park: ParkSnapshot }>(`/api/admin/parks/${code}`, t);
  return fromPark(code, park);
};
export const lookUpPark = async (t: string, code: string) =>
  fromUnit((await req<{ unit: NpsUnit }>(`/api/admin/parks/nps-lookup?code=${encodeURIComponent(code)}`, t)).unit);
export const getParkCandidates = async (t: string) =>
  (await req<{ candidates: NpsUnit[] }>('/api/admin/parks/nps-lookup', t)).candidates.map(fromUnit);
export const previewPark = (t: string, mode: 'add' | 'edit', form: ParkForm) =>
  req<{ guards?: ParkGuards; invalid?: string }>('/api/admin/parks/preview', t, send('POST', { mode, form }));
export const addPark = (t: string, form: ParkForm, acks: ParkAcks) =>
  req('/api/admin/parks', t, send('POST', { ...form, ...acks }));
/** `base` is the park as it was loaded: the server turns the save down if it has changed since. */
export const savePark = async (t: string, form: ParkForm, base: ParkForm, acks: ParkAcks) =>
  fromPark(form.park_code, (await req<{ park: ParkSnapshot }>(`/api/admin/parks/${form.park_code}`, t, send('PATCH', { ...form, base, ...acks }))).park);

/** Everything this write needs confirmed is confirmed. The server checks the same (apps/web/src/lib/parkGuards.ts). */
export function parkConfirmed(code: string, g: ParkGuards, a: ParkAcks) {
  return !(g.structural && a.confirm_code.trim().toLowerCase() !== code)
    && !(badgeLosses(g) > 0 && !a.acknowledge_badge_loss)
    && !(g.coordinateWarning && !a.acknowledge_far_coordinates);
}
export const badgeLosses = (g: ParkGuards) => g.impact.atRiskBadges.reduce((n, b) => n + b.holders.length, 0);

export interface ParkChange {
  id: number; park_code: string; park_name: string | null; action: 'create' | 'update' | 'sync' | 'revert';
  before: Partial<ParkSnapshot> | null; after: Partial<ParkSnapshot>; changed_fields: ParkField[];
  admin_username: string | null; admin_clerk_user_id: string; reverts_change_id: number | null; reverted_by: number | null; created_at: string;
}
export const getParkChanges = (t: string, code?: string) =>
  req<{ changes: ParkChange[] }>(`/api/admin/parks/changes?limit=${code ? 10 : 50}${code ? `&park_code=${code}` : ''}`, t);
export const checkRevert = (t: string, id: number) =>
  req<{ guards: ParkGuards }>(`/api/admin/parks/changes/${id}/revert`, t, send('POST', { dry_run: true }));
export const revertParkChange = (t: string, id: number, acks: ParkAcks) =>
  req(`/api/admin/parks/changes/${id}/revert`, t, send('POST', acks));

export interface NpsChange { park_code: string; park_name: string; field: Exclude<ParkField, 'designation' | 'is_national_park'>; old_value: string | null; new_value: string }
export interface NpsDrift { park_code: string; park_name: string; db_designation: string | null; nps_designation: string; nps_name: string | null }
export const checkNps = (t: string) => req<{ changes?: NpsChange[]; drift?: NpsDrift[] }>('/api/admin/parks/sync', t);
export const applyNps = (t: string, changes: NpsChange[]) =>
  req<{ applied: number; skipped: string[] }>('/api/admin/parks/sync', t, send('POST', { changes }));

export interface StampRow { park_code: string; ink: string; version: string }
export const getStampRows = (t: string) => req<{ stamps: StampRow[] }>('/api/admin/parks/stamps', t);
export const putStamp = (t: string, code: string, svg: string) =>
  req<{ warnings?: string[] }>(`/api/admin/parks/${code}/stamp`, t, send('PUT', { svg }));
export const deleteStamp = (t: string, code: string) => req(`/api/admin/parks/${code}/stamp`, t, send('DELETE'));

// ── One person ───────────────────────────────────────────────────────────────

export interface PersonDetail {
  user: AdminUser;
  bio: string | null;
  clerkOk: boolean;
  counts: {
    bucket: number; likes_given: number; likes_received: number; comments: number; friends: number; pending: number;
    badges: number; reports_made: number; reports_against: number; open_reports_against: number; blocked_by: number;
  };
  posts: { id: number; photo: string | null; caption: string | null; park: string | null; created_at: string; likes: number; comments: number }[];
  visits: { id: number; park: string; park_code: string; visited: string | null; precision: string | null; exact: boolean; visibility: string | null; rating: number | null; created_at: string }[];
  friends: { username: string; display_name: string | null; avatar_url: string | null }[];
  badges: { name: string; earned_at: string }[];
  activeDays: { day: string; count: number }[];
  events: ActivityEvent[];
}
export const getPerson = (t: string, username: string) =>
  req<PersonDetail>(`/api/admin/pages/person?username=${encodeURIComponent(username)}`, t);
/** Deletes the account and everything in it. The server checks the typed username again. */
export const deleteUser = (t: string, id: string, confirmUsername: string) =>
  req(`/api/admin/users/${id}`, t, send('DELETE', { confirmUsername }));

// ── Search ───────────────────────────────────────────────────────────────────

export interface AdminSearchResults {
  people: { username: string; display_name: string | null; avatar_url: string | null; joined: string }[];
  parks: { park_code: string; name: string; designation: string | null; states: string; image_url: string | null }[];
  posts: { id: number; caption: string | null; username: string | null; park_name: string | null; created: string }[];
}
export const searchAdmin = (t: string, q: string) => req<AdminSearchResults>(`/api/admin/search?q=${encodeURIComponent(q)}`, t);
