# Vercel Deployments Proxy

A minimal Vercel proxy server that forwards requests to the
[Vercel List Deployments API](https://vercel.com/docs/rest-api/deployments/list-deployments)
and a mobile-first dashboard to browse deployments.

## Deploy

1. Push this repository to GitHub.
2. Import the repo on [Vercel](https://vercel.com/new).
3. (Optional) Add `VERCEL_TOKEN` in **Project -> Settings -> Environment Variables**
   to use a server-side fallback token.
4. Deploy.

## Usage

### Web UI

Open the deployed URL, paste your Vercel access token, set filters, and hit **Fetch**.
The token is stored in `localStorage` for convenience (never sent anywhere except your proxy).

### API

Endpoint:

    GET /api/deployments?projectId=prj_xxx&target=production&limit=20
    Authorization: Bearer YOUR_ACCESS_TOKEN

Supported query params (whitelisted): `app`, `from`, `limit`, `projectId`,
`projectIds`, `target`, `to`, `users`, `since`, `until`, `state`,
`rollbackCandidate`, `branch`, `sha`, `teamId`, `slug`.

### Curl example

    curl -H "Authorization: Bearer $VERCEL_TOKEN" \
      "https://your-app.vercel.app/api/deployments?limit=10&target=production"

## How it works

**Proxy (`api/deployments.js`)**

- Extracts the token from `Authorization: Bearer …` (falls back to `?token=` or `VERCEL_TOKEN` env var).
- Whitelists only the documented query params and forwards them to `https://api.vercel.com/v7/deployments`.
- Handles CORS preflight and forwards the upstream status + JSON back to the client.

**UI (`public/index.html`)**

- Single-file, no dependencies, mobile-first.
- `body { display: flex; flex-direction: column; overflow: hidden }` with sticky header, flex-1 `main`, and footer.
- Compact fields, collapsible-ready grid on desktop.
- Token saved in `localStorage` for repeat use.
- Deployment cards show state badge, name, target, live URL, commit message, creator, and timestamp.
- Status bar with color-coded dot (loading / ok / error).

## Security notes

- The proxy never stores your token.
- Only GET is allowed; all other methods are rejected.
- Only whitelisted params are forwarded upstream.
