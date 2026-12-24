import { pushDb } from '../../lib/store.mjs';
import { handlePush } from '../../lib/push.mjs';
import { members } from '../../lib/guard.mjs';

export default members((req) => handlePush(req, { db: pushDb, siteUrl: process.env.URL }));
export const config = { path: '/api/push' };
