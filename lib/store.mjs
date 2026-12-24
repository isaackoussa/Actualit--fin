import { getStore } from '@netlify/blobs';
import { refresh } from './snapshot.mjs';
import { store as keepMonths } from './archive.mjs';

const store = () => getStore({ name: 'actualites', consistency: 'strong' });
export const read = () => store().get('snapshot', { type: 'json' });
export async function update(previous) {
  const snapshot = await refresh(previous ?? (await read()));
  await store().setJSON('snapshot', snapshot);
  await keepMonths(archiveDb, snapshot.articles);
  return snapshot;
}

const months = () => getStore({ name: 'archives', consistency: 'strong' });
export const archiveDb = { get: (k) => months().get(k, { type: 'json' }), set: (k, v) => months().setJSON(k, v) };

const people = () => getStore({ name: 'notifications', consistency: 'strong' });
export const pushDb = {
  get: (k) => people().get(k, { type: 'json' }),
  set: (k, v) => people().setJSON(k, v),
  setNew: (k, v) => people().setJSON(k, v, { onlyIfNew: true }),
  delete: (k) => people().delete(k),
  list: async (prefix) => (await people().list({ prefix })).blobs.map((b) => b.key),
};
