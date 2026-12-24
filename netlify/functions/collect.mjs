import { update } from '../../lib/store.mjs';

// Collecte toutes les heures (moins de crédits Netlify), pour que l'app s'ouvre sur des nouvelles déjà prêtes.
export default async () => {
  const { sources } = await update();
  for (const s of sources) if (!s.ok) console.warn(`${s.name} : ${s.error}`);
};

export const config = { schedule: '0 * * * *' };
