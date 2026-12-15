# Canva helper for Scrapbook

Three tiny serverless functions that let the app sign in to Canva (Connect API, OAuth with PKCE)
without putting the integration's client secret inside the app.

1. In the Canva Developer Portal create a **private integration** (Connect API) with scopes
   `design:meta:read`, `design:content:read`, `asset:read`, `profile:read`.
2. Deploy this folder to Vercel (or any Node host). Set environment variables
   `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET`.
3. In the Canva integration, add the redirect URL `https://<your-deployment>/api/callback`.
4. In the app: Settings → Canva → helper address = `https://<your-deployment>`.

The app only ever reads the designs you tap in its picker.
