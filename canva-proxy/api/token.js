// Exchanges the sign-in code (or a refresh token) for Canva access tokens.
// The client secret stays here, never in the app.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { code, code_verifier, refresh_token } = req.body || {};
  const body = new URLSearchParams();
  if (refresh_token) {
    body.set('grant_type', 'refresh_token');
    body.set('refresh_token', refresh_token);
  } else {
    body.set('grant_type', 'authorization_code');
    body.set('code', code);
    body.set('code_verifier', code_verifier);
    body.set('redirect_uri', `https://${req.headers.host}/api/callback`);
  }
  const basic = Buffer.from(`${process.env.CANVA_CLIENT_ID}:${process.env.CANVA_CLIENT_SECRET}`).toString('base64');
  const r = await fetch('https://api.canva.com/rest/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await r.json();
  res.status(r.status).json(data);
}
