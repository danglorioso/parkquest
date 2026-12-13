'use client';

// 404 redirect. A client component on purpose: Next renders a server
// not-found page into every page's payload ahead of time, so a server
// redirect() here threw on every request (and dev React's timing log then
// failed with "'NotFound' cannot have a negative time stamp"). As a client
// component it only runs when a page is actually missing.
import { redirect } from 'next/navigation';

export default function NotFound() {
  redirect('/');
}
