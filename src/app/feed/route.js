import { NextResponse } from 'next/server';
import { getSportsFeed } from '@/lib/sports/feed-read';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);

  if (!url.searchParams.has('sports')) {
    return NextResponse.json(
      { error: 'unknown_feed', events: [], count: 0 },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const hindi = url.searchParams.get('hindi') === '1';
  const timeZone =
    url.searchParams.get('tz') || request.headers.get('x-timezone') || undefined;

  try {
    const feed = await getSportsFeed({ hindi, timeZone });
    return NextResponse.json(feed, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error(
      '[feed] sports read failed:',
      error instanceof Error ? error.message : 'unknown error',
    );
    return NextResponse.json(
      { error: 'sports_feed_unavailable', events: [], count: 0 },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
