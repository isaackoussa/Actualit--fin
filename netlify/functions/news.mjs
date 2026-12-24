import { read, update } from '../../lib/store.mjs';

const STALE = 45 * 60e3;

export default async () => {
  let snapshot = await read();
  if (!snapshot || Date.now() - snapshot.checkedAt > STALE) snapshot = await update(snapshot);
  return Response.json(snapshot, {
    headers: {
      'cache-control': 'public, max-age=60',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=300, stale-while-revalidate=3600',
    },
  });
};

export const config = { path: '/api/news' };
