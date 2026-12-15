// Canva redirects here after sign-in; hand the code back to the app via its own link.
export default function handler(req, res) {
  const q = new URLSearchParams();
  for (const k of ['code', 'state', 'error']) if (req.query[k]) q.set(k, String(req.query[k]));
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const target = `scrapbook://canva?${q}`;
  res.status(200).send(`<!doctype html><meta name="viewport" content="width=device-width"><title>Back to Scrapbook</title>
<body style="font-family:system-ui;text-align:center;padding:40px;background:#f7f1e6;color:#3b2f2f">
<p>Signed in to Canva ✓</p><p><a href="${target}" style="font-size:20px">Return to Scrapbook</a></p>
<script>location.href=${JSON.stringify(target)}</script></body>`);
}
