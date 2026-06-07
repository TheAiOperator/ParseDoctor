# ParseDoctor

ParseDoctor is a public-launch-ready TBC Anniversary parse diagnosis PWA.

It helps World of Warcraft players select a raid, boss, class, and spec, then compare current Warcraft Logs live ranking thresholds against their own logged performance.

The app is intentionally scoped to **TBC Anniversary on Fresh Warcraft Logs** for the launch version.

## Launch Scope

Supported game version:

- TBC Anniversary

Supported raids:

- Karazhan
- Gruul's Lair
- Magtheridon's Lair
- Serpentshrine Cavern
- Tempest Keep

Core launch features:

- Live Warcraft Logs 95 / 99 / 100 DPS thresholds
- Safe 99 chase target
- Top-log kill-time targets
- Top 5 recent logs
- Direct Warcraft Logs report links
- Character comparison against 99 and 100 parse targets
- Kill-speed comparison against top average and fastest top kill
- Optional Warcraft Logs user OAuth routes for archived-event testing
- PWA manifest and service worker
- Mock fallback when credentials or backend are unavailable

Not included in the Lite launch:

- Guaranteed rotation advice
- Gear optimization
- Talent optimization
- Buff/cooldown timeline output for all users
- Scraping
- Blizzard API integration

ParseDoctor should say **Observed rotation pattern from top logs** only when event-level data has actually been analyzed. The Lite launch does not claim perfect rotations.

## Tech Stack

- Vanilla HTML
- Vanilla CSS
- Vanilla JavaScript
- Node.js
- Express
- Warcraft Logs API v2
- GraphQL
- No React
- No build tools
- No external UI library
- No Blizzard API
- No scraping

## GitHub Safety

This project is ready to upload to GitHub.

Do **not** commit real credentials.

The repository includes:

```txt
.env.example
server/.env.example
.gitignore
```

The repository intentionally does **not** include:

```txt
.env
server/.env
server/cache/user-oauth-token.json
node_modules/
```

## Local Development

From the project root:

```bash
npm install
npm start
```

Then open:

```txt
http://localhost:8787
```

For live local testing, create a local `.env` file from `.env.example`:

```bash
cp .env.example .env
```

On Windows, you can simply copy `.env.example`, rename the copy to `.env`, and fill it in.

Local `.env` format:

```bash
PORT=8787
WARCRAFTLOGS_CLIENT_ID=your_client_id
WARCRAFTLOGS_CLIENT_SECRET=your_client_secret
WARCRAFTLOGS_AUTH_BASE_URL=https://www.warcraftlogs.com
WARCRAFTLOGS_BASE_URL=https://fresh.warcraftlogs.com
WARCRAFTLOGS_REDIRECT_URI=http://localhost:8787/auth/warcraftlogs/callback
```

If Warcraft Logs rejects local `http://` redirect URLs, use the deployed production URL instead.

## Public Deployment: Render

Recommended first launch path:

```txt
GitHub repo
→ Render Web Service
→ parsedoctor.theaioperator.dev
```

### Render Settings

Create a Render **Web Service** connected to your GitHub repo.

Use:

```txt
Build Command: npm install
Start Command: npm start
```

Runtime:

```txt
Node
```

Do not manually set `PORT` unless Render instructs you to. Render provides the port automatically.

### Render Environment Variables

Add these in Render's Environment tab:

```bash
WARCRAFTLOGS_CLIENT_ID=your_client_id
WARCRAFTLOGS_CLIENT_SECRET=your_client_secret
WARCRAFTLOGS_AUTH_BASE_URL=https://www.warcraftlogs.com
WARCRAFTLOGS_BASE_URL=https://fresh.warcraftlogs.com
WARCRAFTLOGS_REDIRECT_URI=https://parsedoctor.theaioperator.dev/auth/warcraftlogs/callback
NODE_ENV=production
```

Keep these values in Render. Do not commit them to GitHub.

## Custom Domain

Planned public app URL:

```txt
https://parsedoctor.theaioperator.dev
```

In Render, add custom domain:

```txt
parsedoctor.theaioperator.dev
```

In your DNS provider for `theaioperator.dev`, add a CNAME record:

```txt
Type: CNAME
Name: parsedoctor
Target: your Render service target
```

Render will show the exact target value.

## Warcraft Logs OAuth Redirect

In your Warcraft Logs V2 OAuth client, add this redirect URL for production:

```txt
https://parsedoctor.theaioperator.dev/auth/warcraftlogs/callback
```

For local testing, only add this if Warcraft Logs accepts it:

```txt
http://localhost:8787/auth/warcraftlogs/callback
```

If local HTTP is rejected, test OAuth after public deployment.

## API Routes

### Status

```txt
GET /api/status
```

Shows whether Warcraft Logs credentials are configured and whether the app is in live-ready or mock mode.

### Options

```txt
GET /api/options
GET /api/mock
```

Returns the TBC Anniversary selector matrix and fallback records.

### Parse Targets

```txt
GET /api/parse-targets?gameVersion=TBC%20Anniversary&raid=Gruul%27s%20Lair&boss=Gruul%20the%20Dragonkiller&className=Mage&spec=Fire
```

Main dashboard route. Returns normalized live data when credentials work. Falls back to mock data if live Warcraft Logs is unavailable.

### Live API Test

```txt
GET /api/live/test
```

Tests OAuth client credentials and GraphQL access.

### Live Raw Rankings Diagnostic

```txt
GET /api/live/raw-rankings?raid=Gruul%27s%20Lair&boss=Gruul%20the%20Dragonkiller&className=Mage&spec=Fire&pageLimit=1&size=25
```

Useful for debugging live Warcraft Logs rankings normalization.

### Character Compare

```txt
GET /api/live/character-compare?raid=Gruul%27s%20Lair&boss=Gruul%20the%20Dragonkiller&className=Mage&spec=Fire&characterName=Character&serverSlug=server&serverRegion=US
```

Compares a character against the selected boss/spec's 99 and 100 parse thresholds and kill-speed targets.

Character comparison depends on Warcraft Logs character/ranking visibility. If a character profile is stale or not associated with logs, the app may not find it even if the player has killed the boss.

### User OAuth Status

```txt
GET /auth/warcraftlogs/status
```

Shows whether a Warcraft Logs user-auth token is connected on the server.

### User OAuth Login

```txt
GET /auth/warcraftlogs/login
```

Starts the Warcraft Logs authorization-code flow.

### User OAuth Callback

```txt
GET /auth/warcraftlogs/callback
```

Warcraft Logs redirects here after login/approval.

### User Auth API Test

```txt
GET /api/live/user-test
```

Tests `/api/v2/user` access after user OAuth is connected.

### User Auth Archived Event Diagnostic

```txt
GET /api/live/user-rotation-diagnostic?raid=Gruul%27s%20Lair&boss=Gruul%20the%20Dragonkiller&className=Mage&spec=Fire
```

Tests whether user-authenticated archived report event access works for rotation, buff, and cooldown analysis. This depends on Warcraft Logs account access/subscription behavior.

## Important Product Limits

ParseDoctor can currently provide accurate live ranking intelligence from Warcraft Logs:

- DPS targets
- Parse thresholds
- Safe 99 chase target
- Kill-time targets
- Top logs
- Character comparison where Warcraft Logs exposes the character/ranking data

Archived event-level analysis may require user-authenticated access and Warcraft Logs/Archon account privileges. The app should not invent rotation, buff, cooldown, gear, or talent analytics when event data is unavailable.

## Recommended Launch Checklist

Before making the repo public:

1. Confirm `.env` and `server/.env` are not present.
2. Confirm `.gitignore` is present.
3. Push to GitHub.
4. Create Render Web Service.
5. Add Render environment variables.
6. Deploy.
7. Test `/api/status`.
8. Test `/api/live/test`.
9. Test `/api/parse-targets`.
10. Add `parsedoctor.theaioperator.dev` custom domain.
11. Add production Warcraft Logs redirect URL.
12. Test the PWA from the public URL.

## Local Static Preview

Opening `index.html` directly will use local mock fallback by design.

Live Warcraft Logs data requires the Node/Express backend running through:

```bash
npm start
```

Then open:

```txt
http://localhost:8787
```
