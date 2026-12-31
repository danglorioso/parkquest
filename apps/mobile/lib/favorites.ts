import type { FavoritePark, FavoritePlace } from '@parkquest/types';

// Your ranked list of favorite parks (2.2), from /api/favorites. Each change
// sends one park and gets the whole list back.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

async function request(token: string, path: string, init: RequestInit = {}): Promise<FavoritePark[]> {
  const res = await fetch(`${BASE}/api/favorites${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { favorites: FavoritePark[] }).favorites;
}

export const getFavorites = (token: string) => request(token, '');

/** Adds a park, or moves it if it's already in the list. */
export const putFavorite = (token: string, parkCode: string, place: FavoritePlace) =>
  request(token, '', { method: 'PUT', body: JSON.stringify({ park_code: parkCode, ...place }) });

export const removeFavorite = (token: string, parkCode: string) =>
  request(token, `?park_code=${encodeURIComponent(parkCode)}`, { method: 'DELETE' });
