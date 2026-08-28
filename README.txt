PREDICTOR PRO v4

Render settings
- Build command: npm install
- Start command: npm start
- Environment variable: API_FOOTBALL_KEY

What changed
- Full professional redesign
- No demo data anywhere in production flow
- Current feed filters finished/cancelled/postponed matches
- Current feed includes today + tomorrow upcoming matches, sorted by kick-off
- Live view
- Own Poisson-based goal model on demand
- Over 1.5 / 2.5 / 3.5, BTTS, expected goals, likely score
- Odds-based value calculation where available
- Corners/cards market panels, without invented probabilities
- Favorites stored locally
- No service worker: avoids stale-cache fallback problems
- Cache-Control no-store/no-cache for app shell and API

Important
The free API-FOOTBALL plan has a small daily request allowance. Detailed match analysis is loaded only when a user opens a match.
