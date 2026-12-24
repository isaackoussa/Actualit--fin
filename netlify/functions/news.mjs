import { read, update } from '../../lib/store.mjs';
import { members, PRIVATE } from '../../lib/guard.mjs';

const STALE = 90 * 60e3;

export default members(async () => {
  let snapshot = await read();
  if (!snapshot || Date.now() - snapshot.checkedAt > STALE) snapshot = await update(snapshot);
  return Response.json(snapshot, { headers: PRIVATE });
});

export const config = { path: '/api/news' };
