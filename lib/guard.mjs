import { getUser } from '@netlify/identity';

// Tout ce qui donne des nouvelles passe ici : sans compte confirmé, réponse 401.
export const members = (handler) => async (req, context) => {
  const user = await getUser().catch(() => null);
  if (!user?.email) return Response.json({ error: 'Connexion requise' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  return handler(req, context, user);
};
export const PRIVATE = { 'cache-control': 'private, max-age=60' };
