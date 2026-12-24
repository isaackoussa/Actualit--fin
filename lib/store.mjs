import { getStore } from '@netlify/blobs';
import { refresh } from './snapshot.mjs';

const store = () => getStore({ name: 'actualites', consistency: 'strong' });
export const read = () => store().get('snapshot', { type: 'json' });
export async function update(previous) {
  const snapshot = await refresh(previous ?? (await read()));
  await store().setJSON('snapshot', snapshot);
  return snapshot;
}

const people = () => getStore({ name: 'notifications', consistency: 'strong' });
export const pushDb = {
  get: (k) => people().get(k, { type: 'json' }),
  set: (k, v) => people().setJSON(k, v),
  setNew: (k, v) => people().setJSON(k, v, { onlyIfNew: true }),
  delete: (k) => people().delete(k),
  list: async (prefix) => (await people().list({ prefix })).blobs.map((b) => b.key),
};
