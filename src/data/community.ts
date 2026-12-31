// Cộng đồng: tìm người dùng, hồ sơ người khác, theo dõi, thích, bình luận, bảng tin.
// Tất cả nằm trên Supabase (supabase/004_community.sql). Khách xem được, muốn thích / bình luận / theo dõi thì cần tài khoản
import { alexReact } from './alexEyes';
import { currentAccount } from './auth';

const sb = () => (require('../backend/supabase') as typeof import('../backend/supabase')).supabase;

// Người dùng công khai chỉ có Tên#tag (username chỉ dùng để đăng nhập, không lộ ra)
export interface UserRow {
  id: string;
  name: string;
  tag: string;
  avatar?: string;
  color: string;
  followers: number;
}

export interface ProfileCard extends UserRow {
  cover?: string;
  wall: string;
  following: number;
  isFollowing: boolean;
  posts: number;
}

const COLOR = '#8E6CF0';
const WALL = '#0B4A7A';
const nameOf = (r: { display_name?: string | null }) => r.display_name || 'RZM';

// Chữ "không có mạng / chưa đăng nhập" để màn hình hiện thông báo phù hợp
export class NeedAccount extends Error {}

function requireAccount() {
  const acc = currentAccount();
  if (!acc) throw new NeedAccount('need-account');
  return acc;
}

export async function searchUsers(q: string): Promise<UserRow[]> {
  const { data, error } = await sb().rpc('search_users', { q });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    id: r.id,
    name: nameOf(r),
    tag: r.tag || '',
    avatar: r.avatar_url ?? undefined,
    color: r.avatar_color || COLOR,
    followers: Number(r.followers) || 0,
  }));
}

export async function getProfileCard(id: string): Promise<ProfileCard | null> {
  const { data, error } = await sb().rpc('profile_card', { p_user: id });
  if (error) throw error;
  const r = (data ?? [])[0];
  if (!r) return null;
  return {
    id: r.id,
    name: nameOf(r),
    tag: r.tag || '',
    avatar: r.avatar_url ?? undefined,
    cover: r.cover_url ?? undefined,
    color: r.avatar_color || COLOR,
    wall: r.wall_color || WALL,
    followers: Number(r.followers) || 0,
    following: Number(r.following) || 0,
    isFollowing: !!r.is_following,
    posts: Number(r.posts) || 0,
  };
}

// Friend code (11/12): "zyx/<username>", "@username" or the bare username → that person's card; a zyx://u/<id> link
// works too. null = nobody has that code.
export async function findByCode(code: string): Promise<ProfileCard | null> {
  requireAccount();
  const raw = code.trim();
  const link = raw.match(/^zyx:\/\/u\/([0-9a-f-]{36})/i);
  if (link) return getProfileCard(link[1]);
  const u = raw.toLowerCase().replace(/^(?:zyx|rzm)\//, '').replace(/^@/, '');
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) return null;
  const { data, error } = await sb().rpc('user_by_username', { p_username: u });
  if (error) throw error;
  return data ? getProfileCard(data as string) : null;
}

export async function setFollow(userId: string, follow: boolean) {
  if (follow) alexReact('happy');
  const acc = requireAccount();
  if (follow) {
    const { error } = await sb().from('follows').insert({ followee: userId });
    if (error && error.code !== '23505') throw error; // đã theo dõi rồi thì thôi
  } else {
    const { error } = await sb().from('follows').delete().eq('follower', acc.id).eq('followee', userId);
    if (error) throw error;
  }
}

// ---- Playlist công khai của một người (tab Share / Playlist trong hồ sơ)
export interface SharedPlaylist {
  id: string;
  userId: string;
  localId: string;
  title: string;
  description?: string;
  cover?: string;
  count: number;
  tracks?: import('./mock').Track[];
}
export async function fetchSharedPlaylists(userId: string): Promise<SharedPlaylist[]> {
  const { data, error } = await sb()
    .from('shared_playlists')
    .select('id, user_id, local_id, title, description, cover_url, tracks')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    id: r.id,
    userId: r.user_id,
    localId: r.local_id,
    title: r.title,
    description: r.description ?? undefined,
    cover: r.cover_url ?? r.tracks?.[0]?.thumb ?? undefined,
    count: Array.isArray(r.tracks) ? r.tracks.length : 0,
  }));
}
// Bản Công khai trên server của một playlist trong máy người khác (theo tài khoản + id trong máy)
export async function findSharedPlaylist(userId: string, localId: string): Promise<string | null> {
  const { data, error } = await sb().from('shared_playlists').select('id').eq('user_id', userId).eq('local_id', localId).maybeSingle();
  if (error) throw error;
  return (data?.id as string) ?? null;
}
export async function fetchSharedPlaylist(id: string): Promise<SharedPlaylist | null> {
  const { data, error } = await sb().from('shared_playlists').select('id, user_id, local_id, title, description, cover_url, tracks').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const tracks = (Array.isArray(data.tracks) ? data.tracks : []) as import('./mock').Track[];
  return {
    id: data.id,
    userId: data.user_id,
    localId: data.local_id,
    title: data.title,
    description: data.description ?? undefined,
    cover: data.cover_url ?? tracks[0]?.thumb ?? undefined,
    count: tracks.length,
    tracks,
  };
}

// The newest people who follow me (for the faces next to my name in Library) + how many follow me in total.
// null = guest (no account) or not loaded. Later: a full followers list opens from the "…" bubble
export interface FollowerPeek {
  total: number;
  recent: { id: string; name: string; avatar?: string; color: string }[];
}
export async function getMyFollowers(limit = 3): Promise<FollowerPeek | null> {
  const acc = currentAccount();
  if (!acc) return null;
  const { data, count, error } = await sb()
    .from('follows')
    .select('follower, created_at', { count: 'exact' })
    .eq('followee', acc.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  const ids = (data ?? []).map((r: any) => r.follower as string);
  if (!ids.length) return { total: count ?? 0, recent: [] };
  const { data: profs, error: e2 } = await sb().from('profiles').select('id, display_name, avatar_url, avatar_color').in('id', ids);
  if (e2) throw e2;
  const byId = new Map((profs ?? []).map((p: any) => [p.id, p]));
  return {
    total: count ?? ids.length,
    recent: ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p: any) => ({ id: p.id, name: nameOf(p), avatar: p.avatar_url ?? undefined, color: p.avatar_color || COLOR })),
  };
}
