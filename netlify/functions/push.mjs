import { pushDb } from '../../lib/store.mjs';
import { handlePush } from '../../lib/push.mjs';

export default (req) => handlePush(req, { db: pushDb, siteUrl: process.env.URL });
export const config = { path: '/api/push' };
