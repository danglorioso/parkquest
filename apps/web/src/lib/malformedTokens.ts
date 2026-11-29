import { NextRequest } from 'next/server';

// Clerk decodes cookies and three-part tokens without catching errors, so one it
// can't decode crashes the middleware with a 500 on every route, including
// public ones. Removing the bad one first avoids that. If it was the only
// session token, the request is signed out: protected API routes return 401 and
// public routes work. This only checks the format. Clerk still checks the
// signature and expiry.

function decodePart(part: string): string | null {
  const base64url = part.replace(/=+$/, '');
  // Tokens use base64url, so + and / aren't allowed, but atob accepts them.
  if (!/^[\w-]*$/.test(base64url)) return null;
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const decoded = atob(base64);
    // atob ignores leftover bits, but Clerk's decoder rejects them.
    return btoa(decoded).replace(/=+$/, '') === base64 ? decoded : null;
  } catch {
    return null;
  }
}

function isJsonObject(part: string): boolean {
  const decoded = decodePart(part);
  if (decoded === null) return false;
  try {
    const value: unknown = JSON.parse(decoded);
    return typeof value === 'object' && value !== null;
  } catch {
    return false;
  }
}

// Clerk safely rejects tokens that don't have three parts, so leave those alone.
// That includes other Bearer values, such as the cron secret.
function isMalformed(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [header, payload, signature] = parts;
  return !isJsonObject(header) || !isJsonObject(payload) || decodePart(signature) === null;
}

// Reads the token the way Clerk does: "Bearer <token>", or a token on its own.
function bearerToken(authorization: string): string | null {
  const [scheme, token] = authorization.split(' ', 2);
  if (!token) return scheme;
  return scheme === 'Bearer' ? token : null;
}

const trim = (s: string) => s.replace(/^[ \t]+|[ \t]+$/g, '');

// Reads the session cookies in one part of the Cookie header the way Clerk does,
// or returns null if Clerk can't decode it. Clerk decodes the header before
// splitting it on ";", so one part can turn into several cookies, and a bad
// percent code in any cookie crashes it. It then decodes each value again, but
// that step ignores errors.
function readSessionCookies(rawCookie: string): [name: string, value: string][] | null {
  let decoded: string;
  try {
    decoded = rawCookie.replace(/(%[0-9A-Z]{2})+/g, decodeURIComponent);
  } catch {
    return null;
  }
  return decoded.split(';').flatMap((cookie): [string, string][] => {
    const equals = cookie.indexOf('=');
    if (equals === -1) return [];
    // Clerk also uses suffixed names, such as __session_abc123.
    const name = trim(cookie.slice(0, equals));
    if (!/^__session(_|$)/.test(name)) return [];
    const value = trim(cookie.slice(equals + 1));
    try {
      return [[name, decodeURIComponent(value)]];
    } catch {
      return [[name, value]];
    }
  });
}

function withoutBadCookies(cookies: string[]): string[] {
  // Clerk uses the first cookie with each name, so leave later ones alone.
  const used = new Set<string>();
  return cookies.filter((rawCookie) => {
    const sessions = readSessionCookies(rawCookie);
    if (!sessions) return false;
    const names = new Set(used);
    for (const [name, value] of sessions) {
      if (names.has(name)) continue;
      if (isMalformed(value)) return false;
      names.add(name);
    }
    names.forEach((name) => used.add(name));
    return true;
  });
}

/**
 * Returns the request without anything Clerk can't decode: a token in the
 * Authorization header, a __session cookie, or any cookie with a bad percent
 * code. Returns the same request if there's nothing to remove.
 */
export function withoutMalformedTokens(req: NextRequest): NextRequest {
  const authorization = req.headers.get('authorization');
  const token = authorization && bearerToken(authorization);
  const badHeader = Boolean(token && isMalformed(token));

  const cookies = (req.headers.get('cookie') ?? '').split(';');
  const goodCookies = withoutBadCookies(cookies);
  const hasBadCookies = goodCookies.length < cookies.length;

  if (!badHeader && !hasBadCookies) return req;

  const headers = new Headers(req.headers);
  if (badHeader) headers.delete('authorization');
  if (hasBadCookies) {
    const cookie = goodCookies.join(';').trim();
    if (cookie) headers.set('cookie', cookie);
    else headers.delete('cookie');
  }
  return new NextRequest(req, { headers });
}
