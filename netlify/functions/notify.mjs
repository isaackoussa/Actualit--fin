import { read, pushDb } from '../../lib/store.mjs';
import { notifyAll, sender } from '../../lib/push.mjs';

// Passe toutes les 15 minutes, décalé de la collecte pour lire des nouvelles déjà rangées.
export default async () => {
  const tally = await notifyAll({ db: pushDb, snapshot: await read(), send: await sender(pushDb, process.env.URL) });
  console.log(`Notifications : ${tally.sent} envoyées, ${tally.failed} en échec, ${tally.removed} appareils retirés`);
};
export const config = { schedule: '2,17,32,47 * * * *' };
