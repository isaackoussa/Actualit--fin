import seed from '../../data/archive.json' with { type: 'json' };
import { dossiers, month, monthsBack } from '../../lib/archive.mjs';
import { archiveDb } from '../../lib/store.mjs';
import { members, PRIVATE } from '../../lib/guard.mjs';

// ?mois=2026-11 : les articles du mois. Sans rien : financements et notations des quatre derniers mois.
export default members(async (req) => {
  const m = new URL(req.url).searchParams.get('mois');
  if (m && !monthsBack(Date.now()).includes(m)) return Response.json({ error: 'Mois indisponible' }, { status: 400 });
  return Response.json(m ? { articles: await month(archiveDb, seed, m) } : await dossiers(archiveDb, seed, Date.now()), { headers: PRIVATE });
});

export const config = { path: '/api/archive' };
