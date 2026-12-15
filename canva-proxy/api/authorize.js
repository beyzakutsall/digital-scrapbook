// Starts Canva sign-in for the Scrapbook app (PKCE). The app sends code_challenge + state.
export default function handler(req, res) {
  const { code_challenge, state } = req.query;
  if (!code_challenge || !state) return res.status(400).send('missing code_challenge/state');
  const redirect = `https://${req.headers.host}/api/callback`;
  const scopes = 'design:meta:read design:content:read asset:read profile:read';
  const url = new URL('https://www.canva.com/api/oauth/authorize');
  url.searchParams.set('code_challenge', code_challenge);
  url.searchParams.set('code_challenge_method', 's256');
  url.searchParams.set('scope', scopes);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', process.env.CANVA_CLIENT_ID);
  url.searchParams.set('state', state);
  url.searchParams.set('redirect_uri', redirect);
  res.redirect(302, url.toString());
}
